const { createApp } = Vue;

createApp({
    data() {
        return {
            zipcode: '',
            availableStreets: [],
            loading: false,
            loadingAddresses: false,
            errorMessage: '',
            salesData: [],
            statsCache: {},
            minSize: '',
            maxSize: '',
            selectedTransferTypes: [],
            trimPercentile: 0
        };
    },
    
    mounted() {
        // Initialization
    },
    
    methods: {
        async fetchAddresses() {
            const zipcode = this.zipcode.trim();
            
            if (!zipcode || !/^\d{4}$/.test(zipcode)) {
                this.showError('Please enter a valid 4-digit zip code');
                return;
            }
            
            this.loadingAddresses = true;
            this.errorMessage = '';
            
            try {
                const url = `/api/dawa/streets?postnr=${zipcode}`;
                const response = await fetch(url);
                
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const streets = await response.json();
                
                if (streets.length === 0) {
                    this.showError(`No streets found for zip code ${zipcode}`);
                    return;
                }
                
                // Update available streets
                this.availableStreets = streets.map(name => ({
                    name: name,
                    selected: false
                }));
                
                this.showSuccess(`Found ${streets.length} unique streets in zip code ${zipcode}`);
                
            } catch (error) {
                this.showError('Error fetching streets: ' + error.message);
                console.error('Error:', error);
            } finally {
                this.loadingAddresses = false;
            }
        },
        
        selectAllStreets() {
            this.availableStreets.forEach(street => {
                street.selected = true;
            });
        },
        
        deselectAllStreets() {
            this.availableStreets.forEach(street => {
                street.selected = false;
            });
        },
        
        getSelectedStreets() {
            return this.availableStreets
                .filter(s => s.selected)
                .map(s => s.name);
        },
        
        validateForm() {
            this.errorMessage = '';
            
            if (!this.zipcode.trim()) {
                this.showError('Please enter a zip code');
                return false;
            }
            
            if (!/^\d{4}$/.test(this.zipcode.trim())) {
                this.showError('Zip code must be 4 digits');
                return false;
            }
            
            return true;
        },
        
        showError(message) {
            this.errorMessage = message;
            
            // Hide error after 5 seconds
            setTimeout(() => {
                this.errorMessage = '';
            }, 5000);
        },
        
        showSuccess(message) {
            // You can implement a success message display here
            console.log('Success:', message);
        },
        
        async fetchAddressesByStreet(zipcode, streetName) {
            try {
                const url = `/api/dawa/adresser?postnr=${zipcode}&vejnavn=${encodeURIComponent(streetName)}`;
                const response = await fetch(url);
                
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                
                const addresses = await response.json();
                return addresses;
            } catch (error) {
                console.error(`Error fetching addresses for ${streetName}:`, error);
                return [];
            }
        },
        
        async fetchSalesFromOIS(address) {
            try {
                const addressString = `${address.adgangsadresse.vejstykke.navn} ${address.adgangsadresse.husnr}, ${address.adgangsadresse.postnummer.nr} ${address.adgangsadresse.postnummer.navn}`;
                const addressId = address.id;
                
                // Fetch property data directly with addressId - server will handle BFE lookup and caching
                const propertyResponse = await fetch(`/api/ois/GetPropertyFromAddressId?addressId=${addressId}`);
                if (!propertyResponse.ok) {
                    console.warn(`Could not get property data for ${addressString}`);
                    return null;
                }
                
                const propertyData = await propertyResponse.json();
                
                // Check if there was an error in the response
                if (propertyData.error) {
                    console.warn(`Error getting property data for ${addressString}: ${propertyData.error}`);
                    return null;
                }
                
                // OIS API returns sales in svurCoreSFE.salgList
                const salesList = propertyData?.svurCoreSFE?.salgList;
                if (!salesList || salesList.length === 0) {
                    console.log(`No sales found for ${addressString}`);
                    return null;
                }
                
                console.log(`Found ${salesList.length} sale references for ${addressString}`);
                
                // Fetch full sale details for each sale ID
                const fullSales = [];
                for (const saleRef of salesList) {
                    if (saleRef.salgs_id) {
                        try {
                            const saleResponse = await fetch(`/api/ois/GetSalg?salgId=${saleRef.salgs_id}`);
                            if (saleResponse.ok) {
                                const saleData = await saleResponse.json();
                                if (saleData) {
                                    fullSales.push(saleData);
                                }
                            }
                        } catch (error) {
                            console.warn(`Could not fetch sale ${saleRef.salgs_id}:`, error);
                        }
                        // Increased delay to avoid rate limiting
                        await new Promise(resolve => setTimeout(resolve, 150));
                    }
                }
                
                if (fullSales.length === 0) {
                    console.log(`No detailed sales data found for ${addressString}`);
                    return null;
                }
                
                console.log(`Got ${fullSales.length} full sales records for ${addressString}`);
                
                // Extract property size from building data (bygning where byg007Bygningsnummer = 1)
                let size = null;
                if (propertyData?.bygning && Array.isArray(propertyData.bygning)) {
                    const mainBuilding = propertyData.bygning.find(b => b.byg007Bygningsnummer === 1);
                    if (mainBuilding && mainBuilding.byg041BebyggetAreal) {
                        size = mainBuilding.byg041BebyggetAreal;
                    }
                }
                
                return {
                    address: addressString,
                    addressId: addressId,
                    size: size,
                    sales: fullSales
                };
            } catch (error) {
                console.error('Error fetching sales from OIS:', error);
                return null;
            }
        },
        
        async fetchAllSalesData(zipcode, streets) {
            try {
                console.log(`Fetching sales data for ${streets.length} streets using batch endpoint...`);
                
                for (const streetName of streets) {
                    // Use the new batch endpoint to get all properties for this street
                    const batchUrl = `/api/ois/GetPropertiesForStreet?zipcode=${zipcode}&streetName=${encodeURIComponent(streetName)}`;
                    console.log(`Fetching properties for ${streetName}...`);
                    
                    const batchResponse = await fetch(batchUrl);
                    if (!batchResponse.ok) {
                        console.error(`Failed to fetch properties for ${streetName}`);
                        continue;
                    }
                    
                    const batchData = await batchResponse.json();
                    const { properties } = batchData;
                    
                    console.log(`Got ${properties.length} properties for ${streetName}`);
                    
                    // Process each property
                    for (const propertyItem of properties) {
                        const { address, property, addressId } = propertyItem;
                        
                        // Skip if there was an error or no sales
                        if (property.error || !property.svurCoreSFE?.salgList || property.svurCoreSFE.salgList.length === 0) {
                            continue;
                        }
                        
                        const addressString = `${address.adgangsadresse.vejstykke.navn} ${address.adgangsadresse.husnr}, ${address.adgangsadresse.postnummer.nr} ${address.adgangsadresse.postnummer.navn}`;
                        const salesList = property.svurCoreSFE.salgList;
                        
                        console.log(`Processing ${salesList.length} sales for ${addressString}`);
                        
                        // Fetch full sale details for each sale ID
                        const fullSales = [];
                        for (const saleRef of salesList) {
                            if (saleRef.salgs_id) {
                                try {
                                    const saleResponse = await fetch(`/api/ois/GetSalg?salgId=${saleRef.salgs_id}`);
                                    if (saleResponse.ok) {
                                        const saleData = await saleResponse.json();
                                        if (saleData) {
                                            // Enrich this sale with market prices immediately
                                            await this.enrichSaleWithMarketPrices(saleData, address.adgangsadresse.postnummer.nr);
                                            fullSales.push(saleData);
                                        }
                                    }
                                } catch (error) {
                                    console.warn(`Could not fetch sale ${saleRef.salgs_id}:`, error);
                                }
                                // Delay to avoid rate limiting
                                await new Promise(resolve => setTimeout(resolve, 150));
                            }
                        }
                        
                        if (fullSales.length === 0) {
                            continue;
                        }
                        
                        // Extract property size from building data
                        let size = null;
                        if (property?.bygning && Array.isArray(property.bygning)) {
                            const mainBuilding = property.bygning.find(b => b.byg007Bygningsnummer === 1);
                            if (mainBuilding && mainBuilding.byg041BebyggetAreal) {
                                size = mainBuilding.byg041BebyggetAreal;
                            }
                        }                        

                        this.salesData.push({
                            street: streetName,
                            address: addressString,
                            addressId: addressId,
                            zipcode: address.adgangsadresse.postnummer.nr,
                            size: size,
                            sales: fullSales
                        });
                    }
                }
                
                console.log(`Total sales data collected: ${this.salesData.length} addresses`);
            } catch (error) {
                console.error('Error fetching all sales data:', error);
                this.showError('Error fetching sales data: ' + error.message);
            }
        },
        
        async fetchStatsForZipcode(zipcode) {
            try {
                const response = await fetch('/api/boligsiden/stats', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        zipcode: zipcode
                    })
                });
                
                if (!response.ok) {
                    console.warn(`Failed to get price stats for ${zipcode}`);
                    return null;
                }
                
                const data = await response.json();
                
                // Handle different response formats:
                // 1. Direct array from Boliga API: [{date: ..., value: ...}, ...]
                // 2. Cached format with wrapper: {stats: [...], cachedAt: ...}
                if (data) {
                    // If data has a 'stats' property, extract it
                    if (data.stats && Array.isArray(data.stats)) {
                        return data.stats;
                    }
                    // If data is directly an array
                    if (Array.isArray(data) && data.length > 0) {
                        return data;
                    }
                }
                
                return null;
            } catch (error) {
                console.error(`Error fetching stats for ${zipcode}:`, error);
                return null;
            }
        },
        
        getPriceForDate(statsData, year, month) {
            if (!statsData || !Array.isArray(statsData)) {
                return null;
            }
            
            // Format month as 2-digit string
            const monthStr = month.toString().padStart(2, '0');
            const targetYearMonth = `${year}-${monthStr}`;
            
            // Find the data point that matches the year-month
            // The "date" field has format "1992-03-31T00:00:00", so we can match on year-month
            const dataPoint = statsData.find(d => {
                if (d.date) {
                    const dateYearMonth = d.date.substring(0, 7); // Extract "YYYY-MM"
                    return dateYearMonth === targetYearMonth;
                }
                return false;
            });
            
            return dataPoint ? dataPoint.value : null;
        },
        
        getTodaysPrice(statsData) {
            if (!statsData || !Array.isArray(statsData) || statsData.length === 0) {
                return null;
            }
            
            // Get current year
            const currentYear = new Date().getFullYear();
            
            // Filter all data points for the current year
            const currentYearData = statsData.filter(d => {
                if (d.date) {
                    const year = parseInt(d.date.substring(0, 4));
                    return year === currentYear;
                }
                return false;
            });
            
            // If we have data for current year, calculate average
            if (currentYearData.length > 0) {
                const sum = currentYearData.reduce((acc, d) => acc + (d.value || 0), 0);
                const average = sum / currentYearData.length;
                return Math.round(average);
            }
            
            // No data for current year - get the latest from last year
            const lastYear = currentYear - 1;
            const lastYearData = statsData.filter(d => {
                if (d.date) {
                    const year = parseInt(d.date.substring(0, 4));
                    return year === lastYear;
                }
                return false;
            });
            
            if (lastYearData.length > 0) {
                // Get the last entry from last year (most recent)
                const latestEntry = lastYearData[lastYearData.length - 1];
                return latestEntry ? latestEntry.value : null;
            }
            
            return null;
        },
        
        async enrichSaleWithMarketPrices(sale, zipcode) {
            // Fetch stats for this zipcode if not already cached
            if (!this.statsCache[zipcode]) {
                console.log(`Fetching stats for zipcode ${zipcode}...`);
                this.statsCache[zipcode] = await this.fetchStatsForZipcode(zipcode);
                await new Promise(resolve => setTimeout(resolve, 300)); // Rate limiting
            }
            
            const statsData = this.statsCache[zipcode];
            if (!statsData) {
                console.warn(`No stats data available for zipcode ${zipcode}`);
                return;
            }
            
            // Get today's price from the stats data
            const currentPrice = this.getTodaysPrice(statsData);
            
            // Process the sale
            const dateStr = sale?.hissalgMain?.slutseddel_dato || sale?.hissalgMain?.skoede_dato;
            if (dateStr) {
                const saleDate = new Date(dateStr);
                const saleYear = saleDate.getFullYear();
                const saleMonth = saleDate.getMonth() + 1;
                
                // Try to get monthly price first
                let saleTimePrice = this.getPriceForDate(statsData, saleYear, saleMonth);
                
                // If no monthly data, fall back to yearly average
                if (!saleTimePrice) {
                    const yearData = statsData.filter(d => {
                        if (d.date) {
                            const year = parseInt(d.date.substring(0, 4));
                            return year === saleYear;
                        }
                        return false;
                    });
                    
                    if (yearData.length > 0) {
                        const sum = yearData.reduce((acc, d) => acc + (d.value || 0), 0);
                        const average = sum / yearData.length;
                        saleTimePrice = Math.round(average);
                    }
                }
                
                // Store prices in sale object
                sale._marketPriceAtSale = saleTimePrice;
                sale._marketPriceNow = currentPrice;
                
                // Calculate adjusted price
                if (saleTimePrice && currentPrice && saleTimePrice > 0) {
                    const priceStr = sale?.hissalgMain?.koebesum_beloeb;
                    if (priceStr) {
                        const salePrice = parseInt(priceStr.replace(/[^0-9]/g, ''));
                        if (salePrice > 0) {
                            sale._adjustedPrice = Math.round(salePrice * (currentPrice / saleTimePrice));
                        }
                    }
                }
            }
        },
        
        async handleSubmit() {
            // Reset previous results and errors
            this.salesData = [];
            this.statsCache = {};
            this.errorMessage = '';
            
            // Validate form
            if (!this.validateForm()) {
                return;
            }
            
            const validStreets = this.getSelectedStreets();
            if (validStreets.length === 0) {
                this.showError('Please select at least one street');
                return;
            }
            
            // Show loading
            this.loading = true;
            
            try {
                const zipcodeValue = this.zipcode.trim();
                
                // Fetch stats data for the zipcode upfront
                console.log(`Pre-fetching stats for zipcode ${zipcodeValue}...`);
                this.statsCache[zipcodeValue] = await this.fetchStatsForZipcode(zipcodeValue);
                
                // Fetch sales data from OIS.dk for all streets
                await this.fetchAllSalesData(zipcodeValue, validStreets);
                
                if (this.salesData.length === 0) {
                    this.showError('No sales data found for the selected streets');
                }
                
                // Scroll to results after Vue updates the DOM
                this.$nextTick(() => {
                    const resultsSection = document.querySelector('.results-section');
                    if (resultsSection) {
                        resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                });
                
            } catch (error) {
                this.showError('Error fetching data: ' + error.message);
                console.error('Error:', error);
            } finally {
                this.loading = false;
            }
        },
        
        formatCurrency(value) {
            return new Intl.NumberFormat('da-DK', {
                style: 'currency',
                currency: 'DKK',
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }).format(value);
        },
        
        formatFullDate(dateString) {
            if (!dateString) return '-';
            const date = new Date(dateString);
            return date.toLocaleDateString('da-DK', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        },
        
        formatSaleDate(sale) {
            const dateStr = sale?.hissalgMain?.slutseddel_dato || sale?.hissalgMain?.skoede_dato;
            if (!dateStr) return '-';
            return this.formatFullDate(dateStr);
        },
        
        formatPrice(sale) {
            const priceStr = sale?.hissalgMain?.koebesum_beloeb;
            if (!priceStr) return '-';
            // Remove "DKK" and parse number
            const price = parseInt(priceStr.replace(/[^0-9]/g, ''));
            return this.formatCurrency(price);
        },
        
        formatCashPrice(sale) {
            const priceStr = sale?.hissalgMain?.kontant_koebesum;
            if (!priceStr) return '-';
            const price = parseInt(priceStr.replace(/[^0-9]/g, ''));
            if (price === 0) return '-';
            return this.formatCurrency(price);
        },
        
        getTransferType(sale) {
            const type = sale?.hissalgMain?.overdragelses_tekst;
            return type ? type.trim() : '-';
        },
        
        getRegister(sale) {
            return sale?.hissalgMain?.register || 'SVUR';
        },
        
        getTotalSalesCount() {
            return this.getAllSalesFlattened().length;
        },
        
        getUniqueTransferTypes() {
            const types = new Set();
            
            this.salesData.forEach(property => {
                if (property.sales && property.sales.length > 0) {
                    property.sales.forEach(sale => {
                        const type = this.getTransferType(sale);
                        if (type && type !== '-') {
                            types.add(type);
                        }
                    });
                }
            });
            
            return Array.from(types).sort();
        },
        
        getAverageAdjustedPricePerSqm() {
            const filteredSales = this.getAllSalesFlattened();
            
            if (filteredSales.length === 0) {
                return null;
            }
            
            // Collect all adjusted prices per sqm
            const pricesPerSqm = [];
            
            this.salesData.forEach(property => {
                if (property.sales && property.sales.length > 0) {
                    property.sales.forEach(sale => {
                        // Skip sales without a date
                        const dateStr = sale?.hissalgMain?.slutseddel_dato || sale?.hissalgMain?.skoede_dato;
                        if (!dateStr) {
                            return;
                        }
                        
                        const size = property.size;
                        const transferType = this.getTransferType(sale);
                        
                        // Apply filters
                        if (this.minSize && size < parseInt(this.minSize)) return;
                        if (this.maxSize && size > parseInt(this.maxSize)) return;
                        if (this.selectedTransferTypes.length > 0 && !this.selectedTransferTypes.includes(transferType)) return;
                        
                        // Calculate adjusted price per sqm
                        if (sale._adjustedPrice && size && size > 0) {
                            const adjustedPricePerSqm = sale._adjustedPrice / size;
                            pricesPerSqm.push(adjustedPricePerSqm);
                        }
                    });
                }
            });
            
            if (pricesPerSqm.length === 0) {
                return null;
            }
            
            // Sort prices
            pricesPerSqm.sort((a, b) => a - b);
            
            // Apply percentile trimming if specified
            let trimmedPrices = pricesPerSqm;
            if (this.trimPercentile && this.trimPercentile > 0 && this.trimPercentile < 50) {
                const trimCount = Math.floor(pricesPerSqm.length * (this.trimPercentile / 100));
                if (trimCount > 0) {
                    // Remove trimCount from both ends
                    trimmedPrices = pricesPerSqm.slice(trimCount, pricesPerSqm.length - trimCount);
                }
            }
            
            if (trimmedPrices.length === 0) {
                return null;
            }
            
            // Calculate average of trimmed prices
            const sum = trimmedPrices.reduce((acc, price) => acc + price, 0);
            return Math.round(sum / trimmedPrices.length);
        },
        
        getAllSalesFlattened() {
            // First pass: collect all adjusted prices per sqm to determine trim thresholds
            const pricesPerSqm = [];
            
            this.salesData.forEach(property => {
                if (property.sales && property.sales.length > 0) {
                    property.sales.forEach(sale => {
                        const dateStr = sale?.hissalgMain?.slutseddel_dato || sale?.hissalgMain?.skoede_dato;
                        if (!dateStr) return;
                        
                        const size = property.size;
                        const transferType = this.getTransferType(sale);
                        
                        // Apply filters
                        if (this.minSize && size < parseInt(this.minSize)) return;
                        if (this.maxSize && size > parseInt(this.maxSize)) return;
                        if (this.selectedTransferTypes.length > 0 && !this.selectedTransferTypes.includes(transferType)) return;
                        
                        // Calculate adjusted price per sqm
                        if (sale._adjustedPrice && size && size > 0) {
                            const adjustedPricePerSqm = sale._adjustedPrice / size;
                            pricesPerSqm.push(adjustedPricePerSqm);
                        }
                    });
                }
            });
            
            // Calculate percentile thresholds
            let minThreshold = 0;
            let maxThreshold = Infinity;
            
            if (this.trimPercentile && this.trimPercentile > 0 && this.trimPercentile < 50 && pricesPerSqm.length > 0) {
                const sortedPrices = [...pricesPerSqm].sort((a, b) => a - b);
                const trimCount = Math.floor(sortedPrices.length * (this.trimPercentile / 100));
                
                if (trimCount > 0 && trimCount < sortedPrices.length) {
                    minThreshold = sortedPrices[trimCount];
                    maxThreshold = sortedPrices[sortedPrices.length - trimCount - 1];
                }
            }
            
            // Second pass: build flattened list with percentile filtering applied
            const flattened = [];
            
            this.salesData.forEach(property => {
                if (property.sales && property.sales.length > 0) {
                    property.sales.forEach(sale => {
                        // Skip sales without a date
                        const dateStr = sale?.hissalgMain?.slutseddel_dato || sale?.hissalgMain?.skoede_dato;
                        if (!dateStr) {
                            return; // Skip this sale
                        }
                        
                        const priceStr = sale?.hissalgMain?.koebesum_beloeb;
                        const price = priceStr ? parseInt(priceStr.replace(/[^0-9]/g, '')) : null;
                        const size = property.size;
                        const transferType = this.getTransferType(sale);
                        
                        // Apply filters
                        if (this.minSize && size < parseInt(this.minSize)) return;
                        if (this.maxSize && size > parseInt(this.maxSize)) return;
                        if (this.selectedTransferTypes.length > 0 && !this.selectedTransferTypes.includes(transferType)) return;
                        
                        // Apply percentile trimming
                        if (sale._adjustedPrice && size && size > 0) {
                            const adjustedPricePerSqm = sale._adjustedPrice / size;
                            if (adjustedPricePerSqm < minThreshold || adjustedPricePerSqm > maxThreshold) {
                                return; // Skip this sale (outlier)
                            }
                        }
                        
                        let pricePerSqm = '-';
                        if (price && size && size > 0) {
                            pricePerSqm = this.formatCurrency(Math.round(price / size));
                        }
                        
                        // Get adjusted price if available
                        let adjustedPrice = '-';
                        let adjustedPricePerSqm = '-';
                        if (sale._adjustedPrice) {
                            adjustedPrice = this.formatCurrency(sale._adjustedPrice);
                            
                            // Calculate adjusted price per square meter
                            if (size && size > 0) {
                                adjustedPricePerSqm = this.formatCurrency(Math.round(sale._adjustedPrice / size));
                            }
                        }
                        
                        flattened.push({
                            address: property.address,
                            date: this.formatSaleDate(sale),
                            price: this.formatPrice(sale),
                            size: size ? `${size} m²` : '-',
                            pricePerSqm: pricePerSqm,
                            adjustedPrice: adjustedPrice,
                            adjustedPricePerSqm: adjustedPricePerSqm,
                            transferType: transferType
                        });
                    });
                }
            });
            
            return flattened;
        }
    }
}).mount('#app');
