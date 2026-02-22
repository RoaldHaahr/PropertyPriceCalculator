const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs').promises;

const app = express();
const PORT = 3000;

// Cache file paths
const CACHE_DIR = path.join(__dirname, 'data');
const PROPERTIES_CACHE = path.join(CACHE_DIR, 'properties.json');
const SALES_CACHE = path.join(CACHE_DIR, 'sales.json');
const STREETS_CACHE = path.join(CACHE_DIR, 'streets.json');
const ADDRESSES_CACHE = path.join(CACHE_DIR, 'addresses.json');
const STATS_CACHE = path.join(CACHE_DIR, 'stats.json');

// Helper function to ensure cache directory exists
async function ensureCacheDir() {
    try {
        await fs.access(CACHE_DIR);
    } catch {
        await fs.mkdir(CACHE_DIR, { recursive: true });
        console.log('[CACHE] Created data directory');
    }
}

// Helper function to read cache file
async function readCache(cacheFile) {
    try {
        const data = await fs.readFile(cacheFile, 'utf8');
        return JSON.parse(data);
    } catch {
        return {};
    }
}

// Helper function to write cache file
async function writeCache(cacheFile, data) {
    await ensureCacheDir();
    await fs.writeFile(cacheFile, JSON.stringify(data, null, 2), 'utf8');
}

// Helper function to get property from cache
async function getCachedProperty(addressId) {
    const cache = await readCache(PROPERTIES_CACHE);
    return cache[addressId] || null;
}

// Helper function to save property to cache
async function cacheProperty(addressId, bfe, data) {
    const cache = await readCache(PROPERTIES_CACHE);
    cache[addressId] = {
        bfe: bfe,
        data: data,
        cachedAt: new Date().toISOString()
    };
    await writeCache(PROPERTIES_CACHE, cache);
    console.log(`[CACHE] Saved property for address ID ${addressId} (BFE: ${bfe})`);
}

// Helper function to get sale from cache
async function getCachedSale(saleId) {
    const cache = await readCache(SALES_CACHE);
    return cache[saleId] || null;
}

// Helper function to save sale to cache
async function cacheSale(saleId, data) {
    const cache = await readCache(SALES_CACHE);
    cache[saleId] = {
        data: data,
        cachedAt: new Date().toISOString()
    };
    await writeCache(SALES_CACHE, cache);
    console.log(`[CACHE] Saved sale ID ${saleId}`);
}

// Helper function to get streets from cache by zip code
async function getCachedStreets(zipcode) {
    const cache = await readCache(STREETS_CACHE);
    return cache[zipcode] || null;
}

// Helper function to save streets to cache
async function cacheStreets(zipcode, streets) {
    const cache = await readCache(STREETS_CACHE);
    cache[zipcode] = {
        streets: streets,
        cachedAt: new Date().toISOString()
    };
    await writeCache(STREETS_CACHE, cache);
    console.log(`[CACHE] Saved ${streets.length} streets for zip code ${zipcode}`);
}

// Helper function to get addresses from cache
async function getCachedAddresses(key) {
    const cache = await readCache(ADDRESSES_CACHE);
    return cache[key] || null;
}

// Helper function to save addresses to cache
async function cacheAddresses(key, addresses) {
    const cache = await readCache(ADDRESSES_CACHE);
    cache[key] = {
        addresses: addresses,
        cachedAt: new Date().toISOString()
    };
    await writeCache(ADDRESSES_CACHE, cache);
    console.log(`[CACHE] Saved ${addresses.length} addresses for key ${key}`);
}

// Helper function to get stats from cache
async function getCachedStats(zipcode) {
    const cache = await readCache(STATS_CACHE);
    return cache[zipcode] || null;
}

// Helper function to save stats to cache
async function cacheStats(zipcode, stats) {
    const cache = await readCache(STATS_CACHE);
    cache[zipcode] = {
        stats: stats,
        cachedAt: new Date().toISOString()
    };
    await writeCache(STATS_CACHE, cache);
    console.log(`[CACHE] Saved stats for zipcode ${zipcode}`);
}

// Initialize cache on startup
ensureCacheDir().catch(console.error);

// Enable CORS for all routes
app.use(cors());

// Parse JSON bodies
app.use(express.json());

// Serve static files from the current directory
app.use(express.static('.'));

// Proxy endpoint for DAWA autocomplete API
app.get('/api/dawa/autocomplete', async (req, res) => {
    try {
        const queryString = new URLSearchParams(req.query).toString();
        const url = `https://dawa.aws.dk/autocomplete?${queryString}`;
        
        console.log(`[DAWA] Fetching: ${url}`);
        
        const response = await fetch(url);
        const data = await response.json();
        
        console.log(`[DAWA] Response: ${data.length} suggestions`);
        res.json(data);
    } catch (error) {
        console.error('[DAWA] Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Proxy endpoint for Dataforsyningen API (address lookup)
app.get('/api/dawa/adresser', async (req, res) => {
    try {
        const queryString = new URLSearchParams(req.query).toString();
        const postnr = req.query.postnr;
        const vejnavn = req.query.vejnavn;
        
        // Create cache key based on query parameters
        let cacheKey = null;
        if (postnr && vejnavn) {
            cacheKey = `${postnr}_${vejnavn}`;
        } else if (postnr) {
            cacheKey = postnr;
        }
        
        // Check cache first
        if (cacheKey) {
            const cached = await getCachedAddresses(cacheKey);
            if (cached) {
                console.log(`[CACHE] Addresses for ${cacheKey} found in cache (${cached.addresses.length} addresses, cached at ${cached.cachedAt})`);
                return res.json(cached.addresses);
            }
        }
        
        const url = `https://api.dataforsyningen.dk/adresser?${queryString}`;
        
        console.log(`[DAWA] Fetching: ${url}`);
        
        const response = await fetch(url);
        const data = await response.json();
        
        console.log(`[DAWA] Response: ${data.length} addresses`);
        
        // Cache the result
        if (cacheKey) {
            await cacheAddresses(cacheKey, data);
        }
        
        // If fetching by zip code only (no vejnavn), also extract and cache unique streets
        if (postnr && !vejnavn && data.length > 0) {
            const streetNames = new Set();
            data.forEach(address => {
                if (address.adgangsadresse?.vejstykke?.navn) {
                    streetNames.add(address.adgangsadresse.vejstykke.navn);
                }
            });
            
            const uniqueStreets = Array.from(streetNames).sort();
            if (uniqueStreets.length > 0) {
                await cacheStreets(postnr, uniqueStreets);
            }
        }
        
        res.json(data);
    } catch (error) {
        console.error('[DAWA] Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Dedicated endpoint to get streets for a zip code (checks streets cache first)
app.get('/api/dawa/streets', async (req, res) => {
    try {
        const postnr = req.query.postnr;
        
        if (!postnr) {
            return res.status(400).json({ error: 'postnr parameter is required' });
        }
        
        // Check streets cache first
        const cachedStreets = await getCachedStreets(postnr);
        if (cachedStreets) {
            console.log(`[CACHE] Streets for zip code ${postnr} found in cache (${cachedStreets.streets.length} streets, cached at ${cachedStreets.cachedAt})`);
            return res.json(cachedStreets.streets);
        }
        
        // If not in streets cache, check if we have addresses cached
        const cachedAddresses = await getCachedAddresses(postnr);
        if (cachedAddresses) {
            console.log(`[CACHE] Extracting streets from cached addresses for zip code ${postnr}`);
            const streetNames = new Set();
            cachedAddresses.addresses.forEach(address => {
                if (address.adgangsadresse?.vejstykke?.navn) {
                    streetNames.add(address.adgangsadresse.vejstykke.navn);
                }
            });
            
            const uniqueStreets = Array.from(streetNames).sort();
            await cacheStreets(postnr, uniqueStreets);
            return res.json(uniqueStreets);
        }
        
        // Neither cache exists, fetch addresses and extract streets
        const url = `https://api.dataforsyningen.dk/adresser?postnr=${postnr}`;
        console.log(`[DAWA] Fetching addresses to extract streets: ${url}`);
        
        const response = await fetch(url);
        const addresses = await response.json();
        
        console.log(`[DAWA] Response: ${addresses.length} addresses`);
        
        // Cache addresses
        await cacheAddresses(postnr, addresses);
        
        // Extract and cache streets
        const streetNames = new Set();
        addresses.forEach(address => {
            if (address.adgangsadresse?.vejstykke?.navn) {
                streetNames.add(address.adgangsadresse.vejstykke.navn);
            }
        });
        
        const uniqueStreets = Array.from(streetNames).sort();
        if (uniqueStreets.length > 0) {
            await cacheStreets(postnr, uniqueStreets);
        }
        
        res.json(uniqueStreets);
    } catch (error) {
        console.error('[DAWA] Error fetching streets:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Proxy endpoint for OIS.dk search API
app.get('/api/ois/soeg', async (req, res) => {
    try {
        const queryString = new URLSearchParams(req.query).toString();
        const url = `https://www.ois.dk/api/soeg?${queryString}`;
        
        console.log(`[OIS] Searching: ${url}`);
        
        const response = await fetch(url);
        const data = await response.json();
        
        console.log(`[OIS] Search results: ${data.length || 0} items`);
        res.json(data);
    } catch (error) {
        console.error('[OIS] Search error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Proxy endpoint for OIS.dk GetBFEFromAddressId API
app.get('/api/ois/GetBFEFromAddressId', async (req, res) => {
    try {
        const queryString = new URLSearchParams(req.query).toString();
        const url = `https://www.ois.dk/api/property/GetBFEFromAddressId?${queryString}`;
        
        console.log(`[OIS] Fetching BFE: ${url}`);
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json, text/plain, */*'
            }
        });
        
        if (!response.ok) {
            console.warn(`[OIS] GetBFE HTTP error: ${response.status}`);
            return res.json({ bfe: null, error: `HTTP ${response.status}` });
        }
        
        // Try to get the response text first
        const text = await response.text();
        
        // Try to parse as JSON
        try {
            const data = JSON.parse(text);
            
            // OIS sometimes returns just a number, sometimes an object
            if (typeof data === 'number') {
                console.log(`[OIS] BFE data received: ${data}`);
                res.json({ bfe: data });
            } else if (data && typeof data === 'object') {
                console.log(`[OIS] BFE data received:`, data);
                res.json(data);
            } else {
                console.warn(`[OIS] Unexpected BFE response format:`, data);
                res.json({ bfe: null });
            }
        } catch (parseError) {
            console.error(`[OIS] Failed to parse response as JSON. Text:`, text.substring(0, 200));
            return res.json({ bfe: null, error: 'Invalid JSON response' });
        }
    } catch (error) {
        console.error('[OIS] GetBFE error:', error.message);
        res.json({ bfe: null, error: error.message });
    }
});

// Proxy endpoint to get property from address ID
// Checks cache first, then calls OIS GetBFEFromAddressId and GetPropertyFromBFE
app.get('/api/ois/GetPropertyFromAddressId', async (req, res) => {
    try {
        const addressId = req.query.addressId;
        
        if (!addressId) {
            return res.status(400).json({ error: 'addressId parameter is required' });
        }
        
        // Step 1: Check cache first
        const cached = await getCachedProperty(addressId);
        if (cached) {
            console.log(`[CACHE] Property for address ID ${addressId} found in cache (BFE: ${cached.bfe || 'null'}, cached at ${cached.cachedAt})`);
            return res.json(cached.data);
        }
        
        // Step 2: Call OIS GetBFEFromAddressId to get the BFE with retry logic
        console.log(`[OIS] Getting BFE for address ID ${addressId}`);
        let bfeValue = null;
        
        const maxRetries = 4;
        const retryDelay = 1500; // 1.5 seconds between retries
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const bfeUrl = `https://www.ois.dk/api/property/GetBFEFromAddressId?addressId=${addressId}`;
                
                if (attempt > 1) {
                    console.log(`[OIS] Retry attempt ${attempt}/${maxRetries} for address ID ${addressId} after ${retryDelay}ms delay`);
                    await new Promise(resolve => setTimeout(resolve, retryDelay));
                }
                
                const bfeResponse = await fetch(bfeUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Accept': 'application/json, text/plain, */*'
                    }
                });
                
                if (bfeResponse.ok) {
                    const bfeText = await bfeResponse.text();
                    const bfeData = JSON.parse(bfeText);
                    
                    if (typeof bfeData === 'number') {
                        bfeValue = bfeData;
                    } else if (bfeData && bfeData.bfe) {
                        bfeValue = bfeData.bfe;
                    }
                    
                    if (bfeValue) {
                        console.log(`[OIS] Got BFE ${bfeValue} for address ID ${addressId}`);
                        break; // Success, exit retry loop
                    } else {
                        // No BFE found but response was OK - not a retry-able error
                        console.log(`[OIS] No BFE returned for address ID ${addressId}`);
                        break; // Exit retry loop
                    }
                } else {
                    console.warn(`[OIS] GetBFEFromAddressId HTTP error ${bfeResponse.status} (attempt ${attempt}/${maxRetries})`);
                    if (attempt === maxRetries) {
                        console.error(`[OIS] All retry attempts exhausted for address ID ${addressId}`);
                    }
                }
            } catch (bfeError) {
                console.error(`[OIS] Error getting BFE for address ID ${addressId} (attempt ${attempt}/${maxRetries}):`, bfeError.message);
                if (attempt === maxRetries) {
                    console.error(`[OIS] All retry attempts exhausted for address ID ${addressId}`);
                }
            }
        }
        
        // If no BFE found, return error without caching
        if (!bfeValue) {
            console.warn(`[OIS] No BFE available for address ID ${addressId}`);
            const emptyResult = { svurCoreSFE: { salgList: [] }, error: 'No BFE found' };
            return res.json(emptyResult);
        }
        
        // Step 3: Call OIS GetPropertyFromBFE with the BFE parameter
        const propertyUrl = `https://www.ois.dk/api/property/GetPropertyFromBFE?bfe=${bfeValue}`;
        console.log(`[OIS] Fetching property from BFE ${bfeValue}`);
        
        const propertyResponse = await fetch(propertyUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json, text/plain, */*'
            }
        });
        
        if (!propertyResponse.ok) {
            console.warn(`[OIS] GetPropertyFromBFE HTTP error: ${propertyResponse.status}`);
            const errorResult = { svurCoreSFE: { salgList: [] }, error: `HTTP ${propertyResponse.status}` };
            return res.json(errorResult);
        }
        
        const propertyText = await propertyResponse.text();
        
        try {
            const propertyData = JSON.parse(propertyText);
            const salesCount = propertyData?.svurCoreSFE?.salgList?.length || 0;
            
            console.log(`[OIS] Property data received with ${salesCount} sales`);
            
            // Step 4: Cache only successful results and return
            await cacheProperty(addressId, bfeValue, propertyData);
            res.json(propertyData);
        } catch (parseError) {
            console.error(`[OIS] Failed to parse property response. Text:`, propertyText.substring(0, 200));
            const parseErrorResult = { svurCoreSFE: { salgList: [] }, error: 'Invalid JSON response' };
            return res.json(parseErrorResult);
        }
    } catch (error) {
        console.error('[OIS] GetPropertyFromAddressId error:', error.message);
        const catchErrorResult = { svurCoreSFE: { salgList: [] }, error: error.message };
        res.json(catchErrorResult);
    }
});

// Endpoint to get all properties for a zipcode and street name
// Fetches addresses from DAWA, checks cache, and fills in missing properties
app.get('/api/ois/GetPropertiesForStreet', async (req, res) => {
    try {
        const zipcode = req.query.zipcode || req.query.postnr;
        const streetName = req.query.streetName || req.query.vejnavn;
        
        if (!zipcode || !streetName) {
            return res.status(400).json({ error: 'zipcode and streetName parameters are required' });
        }
        
        console.log(`[BATCH] Getting all properties for ${streetName}, ${zipcode}`);
        
        // Step 1: Get all addresses for this street
        const cacheKey = `${zipcode}_${streetName}`;
        let addresses = [];
        
        // Check cache first
        const cachedAddresses = await getCachedAddresses(cacheKey);
        if (cachedAddresses) {
            addresses = cachedAddresses.addresses;
            console.log(`[CACHE] Found ${addresses.length} cached addresses for ${streetName}`);
        } else {
            // Fetch from DAWA
            const dawaUrl = `https://api.dataforsyningen.dk/adresser?postnr=${zipcode}&vejnavn=${encodeURIComponent(streetName)}`;
            console.log(`[DAWA] Fetching addresses: ${dawaUrl}`);
            
            const dawaResponse = await fetch(dawaUrl);
            addresses = await dawaResponse.json();
            
            console.log(`[DAWA] Got ${addresses.length} addresses`);
            
            // Cache the addresses
            await cacheAddresses(cacheKey, addresses);
        }
        
        if (addresses.length === 0) {
            console.log(`[BATCH] No addresses found for ${streetName}, ${zipcode}`);
            return res.json({ addresses: [], properties: [] });
        }
        
        // Step 2: Check which properties are already cached
        const propertiesCache = await readCache(PROPERTIES_CACHE);
        const results = [];
        const missingAddressIds = [];
        
        for (const address of addresses) {
            const addressId = address.id;
            
            if (propertiesCache[addressId]) {
                // Property is cached
                console.log(`[CACHE] Property for address ID ${addressId} found in cache`);
                results.push({
                    addressId: addressId,
                    address: address,
                    property: propertiesCache[addressId].data,
                    cached: true
                });
            } else {
                // Property needs to be fetched
                missingAddressIds.push({ addressId, address });
            }
        }
        
        console.log(`[BATCH] ${results.length} properties cached, ${missingAddressIds.length} need to be fetched`);
        
        // Step 3: Fetch missing properties with rate limiting
        for (const { addressId, address } of missingAddressIds) {
            try {
                console.log(`[BATCH] Fetching property for address ID ${addressId}`);
                
                // Check cache again (in case it was just added)
                const cached = await getCachedProperty(addressId);
                if (cached) {
                    results.push({
                        addressId: addressId,
                        address: address,
                        property: cached.data,
                        cached: true
                    });
                    continue;
                }
                
                // Fetch BFE with retry logic
                let bfeValue = null;
                const maxRetries = 4;
                const retryDelay = 1500;
                
                for (let attempt = 1; attempt <= maxRetries; attempt++) {
                    try {
                        const bfeUrl = `https://www.ois.dk/api/property/GetBFEFromAddressId?addressId=${addressId}`;
                        
                        if (attempt > 1) {
                            console.log(`[BATCH] Retry ${attempt}/${maxRetries} for address ID ${addressId}`);
                            await new Promise(resolve => setTimeout(resolve, retryDelay));
                        }
                        
                        const bfeResponse = await fetch(bfeUrl, {
                            headers: {
                                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                                'Accept': 'application/json, text/plain, */*'
                            }
                        });
                        
                        if (bfeResponse.ok) {
                            const bfeText = await bfeResponse.text();
                            const bfeData = JSON.parse(bfeText);
                            
                            if (typeof bfeData === 'number') {
                                bfeValue = bfeData;
                            } else if (bfeData && bfeData.bfe) {
                                bfeValue = bfeData.bfe;
                            }
                            
                            if (bfeValue) {
                                console.log(`[BATCH] Got BFE ${bfeValue} for address ID ${addressId}`);
                                break;
                            } else {
                                break; // No BFE but response OK
                            }
                        } else if (attempt === maxRetries) {
                            console.warn(`[BATCH] Failed to get BFE for address ID ${addressId} after ${maxRetries} attempts`);
                        }
                    } catch (bfeError) {
                        if (attempt === maxRetries) {
                            console.error(`[BATCH] BFE fetch error for address ID ${addressId}:`, bfeError.message);
                        }
                    }
                }
                
                if (!bfeValue) {
                    console.warn(`[BATCH] No BFE for address ID ${addressId}, skipping`);
                    results.push({
                        addressId: addressId,
                        address: address,
                        property: { svurCoreSFE: { salgList: [] }, error: 'No BFE found' },
                        cached: false
                    });
                    continue;
                }
                
                // Fetch property from BFE
                const propertyUrl = `https://www.ois.dk/api/property/GetPropertyFromBFE?bfe=${bfeValue}`;
                const propertyResponse = await fetch(propertyUrl, {
                    headers: {
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                        'Accept': 'application/json, text/plain, */*'
                    }
                });
                
                if (propertyResponse.ok) {
                    const propertyText = await propertyResponse.text();
                    const propertyData = JSON.parse(propertyText);
                    
                    // Cache the property
                    await cacheProperty(addressId, bfeValue, propertyData);
                    
                    results.push({
                        addressId: addressId,
                        address: address,
                        property: propertyData,
                        cached: false
                    });
                    
                    console.log(`[BATCH] Property fetched and cached for address ID ${addressId}`);
                } else {
                    console.warn(`[BATCH] Property fetch failed for BFE ${bfeValue}`);
                    results.push({
                        addressId: addressId,
                        address: address,
                        property: { svurCoreSFE: { salgList: [] }, error: `HTTP ${propertyResponse.status}` },
                        cached: false
                    });
                }
                
                // Rate limiting delay between requests
                await new Promise(resolve => setTimeout(resolve, 300));
                
            } catch (error) {
                console.error(`[BATCH] Error fetching property for address ID ${addressId}:`, error.message);
                results.push({
                    addressId: addressId,
                    address: address,
                    property: { svurCoreSFE: { salgList: [] }, error: error.message },
                    cached: false
                });
            }
        }
        
        console.log(`[BATCH] Completed: ${results.length} total properties for ${streetName}, ${zipcode}`);
        
        res.json({
            zipcode: zipcode,
            streetName: streetName,
            totalAddresses: addresses.length,
            properties: results
        });
        
    } catch (error) {
        console.error('[BATCH] GetPropertiesForStreet error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Proxy endpoint for OIS.dk GetSalg API (individual sale by ID)
app.get('/api/ois/GetSalg', async (req, res) => {
    try {
        const saleId = req.query.salgId;
        
        // Check cache first
        const cached = await getCachedSale(saleId);
        if (cached) {
            console.log(`[CACHE] Sale ID ${saleId} found in cache (cached at ${cached.cachedAt})`);
            return res.json(cached.data);
        }
        
        const queryString = new URLSearchParams(req.query).toString();
        const url = `https://www.ois.dk/api/svur/GetSalg?${queryString}`;
        
        console.log(`[OIS] Fetching sale: ${url}`);
        
        const response = await fetch(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'Accept': 'application/json, text/plain, */*'
            }
        });
        
        if (!response.ok) {
            console.warn(`[OIS] GetSalg HTTP error: ${response.status}`);
            return res.json(null);
        }
        
        const text = await response.text();
        
        try {
            const data = JSON.parse(text);
            console.log(`[OIS] Sale data received for ID ${saleId}`);
            
            // Cache the result
            await cacheSale(saleId, data);
            
            res.json(data);
        } catch (parseError) {
            console.warn(`[OIS] Failed to parse sale response for ID ${saleId}`);
            return res.json(null);
        }
    } catch (error) {
        console.error('[OIS] GetSalg error:', error.message);
        res.json(null);
    }
});

// Proxy endpoint for Boliga.dk API (price statistics)
app.post('/api/boligsiden/stats', async (req, res) => {
    try {
        const zipcode = req.body.zipcode;
        
        if (!zipcode) {
            return res.status(400).json({ error: 'zipcode is required' });
        }
        
        // Check cache first
        const cached = await getCachedStats(zipcode);
        if (cached) {
            console.log(`[CACHE] Stats for zipcode ${zipcode} found in cache (cached at ${cached.cachedAt})`);
            return res.json(cached.stats);
        }
        
        // Boliga.dk API - areaid is 2 followed by the zipcode
        const areaid = `2${zipcode}`;
        const url = `https://api.boliga.dk/api/v2/statistics/rkrsearch?areaid=${areaid}&datatype=0&rkrpropertytype=0`;
        
        console.log(`[BOLIGA] Fetching stats for zipcode ${zipcode} (areaid: ${areaid})`);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
            }
        });
        
        if (!response.ok) {
            console.error(`[BOLIGA] HTTP error: ${response.status}`);
            return res.status(response.status).json({ error: `HTTP ${response.status}` });
        }
        
        const data = await response.json();
        
        console.log(`[BOLIGA] Response received with ${data?.length || 0} data points`);
        
        // Cache the result
        await cacheStats(zipcode, data);
        
        res.json(data);
    } catch (error) {
        console.error('[BOLIGA] Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Serve index.html for root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`\n🚀 Real Estate Calculator Server`);
    console.log(`📍 URL: http://localhost:${PORT}`);
    console.log(`\n✅ Proxy endpoints ready:`);
    console.log(`   - GET  /api/dawa/adresser (Dataforsyningen)`);
    console.log(`   - GET  /api/ois/salg (OIS.dk)`);
    console.log(`   - POST /api/boligsiden/stats (Boligsiden)`);
    console.log(`\n💾 Caching enabled:`);
    console.log(`   - Properties: ${PROPERTIES_CACHE}`);
    console.log(`   - Sales: ${SALES_CACHE}`);
    console.log(`   - Streets: ${STREETS_CACHE}`);
    console.log(`   - Addresses: ${ADDRESSES_CACHE}`);
    console.log(`   - Stats: ${STATS_CACHE}`);
    console.log(`\n🔄 Server will automatically reload when you refresh the browser\n`);
});
