# Real Estate Price Calculator

A Vue.js web application to fetch and display property sales data for Danish real estate with market-adjusted price calculations using OIS.dk API, Boliga.dk statistics, and Dataforsyningen address lookup.

## Features

- **Zip Code Search**: Enter a Danish zip code to fetch all available streets
- **Auto-populate Streets**: Fetch all street names from a zip code via Dataforsyningen API
- **Street Selection**: Select specific streets from the fetched list using checkboxes
- **Property Sales Data**: Automatically fetch all property sales from OIS.dk for all addresses on selected streets
- **Market-Adjusted Prices**: Calculate today's equivalent price for historical sales using Boliga.dk market data
  - Uses yearly average market prices for accurate adjustments
  - Automatically falls back to previous year if current year data unavailable
- **Comprehensive Filtering**:
  - **Size Range**: Filter properties by minimum and maximum size (m²)
  - **Transfer Type**: Multi-select filter for different sale types (e.g., Almindeligt salg, Familiehandel)
  - **Outlier Trimming**: Remove top and bottom percentiles to exclude extreme outliers from calculations
- **Average Price Display**: Shows filtered average adjusted price per m² across all selected properties
- **Individual Sales History**: View property-by-property sales data with:
  - Original sale date and price (formatted in DKK)
  - Property area and original price per square meter
  - **Adjusted price**: Today's equivalent value based on market trends
  - **Adjusted price per m²**: Current market-adjusted value per square meter
  - Transfer type for each sale

## Architecture

This application uses a **Node.js/Express proxy server** to handle API requests. The Danish public APIs (OIS.dk and Dataforsyningen) don't support CORS headers, so they cannot be called directly from browsers. The proxy server:

- Runs on `localhost:3000`
- Serves the static frontend files
- Proxies API requests to external services
- Adds CORS headers to allow browser access
- Implements file-based caching to improve performance

### API Endpoints

The backend proxy provides these endpoints:

- `GET /api/dawa/streets` - Fetch all unique street names for a zip code
- `GET /api/dawa/adresser` - Fetch addresses for specific street and zip code
- `GET /api/ois/GetPropertyFromAddressId` - Fetch property data by address ID (with caching)
- `GET /api/ois/GetPropertiesForStreet` - Batch fetch properties for an entire street
- `GET /api/ois/GetSalg` - Fetch detailed sale information by sale ID
- `POST /api/boliga/stats` - Proxy to Boliga.dk (quarterly price statistics with caching)

## Setup

### Prerequisites
- Node.js (version 14 or higher)

### Installation

1. **Install Dependencies**
   ```bash
   npm install
   ```
   This installs Express, CORS, and other required packages.

2. **Run Development Server**
   ```bash
   npm run dev
   ```
   This starts the proxy server at `http://localhost:3000`

3. **Open in Browser**
   - Navigate to `http://localhost:3000` in your web browser

## Usage

1. **Enter Zip Code**
   - Enter a 4-digit Danish zip code (e.g., 8381)
   - Click "🔍 Search Addresses" or press Enter to fetch all street names from that zip code

2. **Select Streets**
   - Check the boxes next to the streets you want to analyze
   - Use "Select All" or "Deselect All" buttons for quick selection
   - The header shows how many streets are selected (e.g., "5/45 selected")

3. **Submit**
   - Click "Get Prices" to fetch the data
   - The app will:
     - Pre-fetch market statistics from Boliga.dk for the zip code
     - Fetch all properties on selected streets
     - Enrich each sale with market-adjusted prices
     - Display results with filtering options

4. **Apply Filters** (after results are loaded)
   - **Min/Max Size**: Filter properties by size range in m²
   - **Transfer Types**: Select one or more transfer types to include
   - **Trim Outliers**: Enter a percentage (e.g., 5) to remove extreme values from top and bottom
   - All filters update the list and average price in real-time

## API Integration

The application integrates with three Danish APIs:

### 1. Dataforsyningen Address API (DAWA)
- **Streets Endpoint**: `https://api.dataforsyningen.dk/adresser?postnr={zipcode}`
- **Addresses Endpoint**: `https://api.dataforsyningen.dk/adresser?postnr={zipcode}&vejnavn={streetName}`
- **Method**: GET
- **Purpose**: 
  - Fetch all unique street names for a given zip code
  - Fetch specific addresses by street name for OIS.dk lookup
- **Authentication**: None required (public API)

### 2. Boliga.dk Statistics API
- **Endpoint**: `https://api.boliga.dk/api/v2/statistics/rkrsearch?areaid=2{zipcode}`
- **Method**: GET
- **Purpose**: Fetch quarterly real estate price statistics per m² for a zip code
- **Data Format**: Array of `{date, value}` objects with quarterly data
- **Caching**: Results are cached server-side in `data/stats.json`
- **Price Calculation**:
  - Current price: Average of all quarters in current year, or latest from previous year if unavailable
  - Historical price: Monthly price if available, otherwise yearly average for sale year
  - Adjustment ratio: `adjusted_price = original_price × (current_price / historical_price)`

### 3. OIS.dk Property Sales API
- **Property Endpoint**: `https://www.ois.dk/api/ejendom/GetPropertyFromAddressId?addressId={addressId}`
- **Sale Endpoint**: `https://www.ois.dk/api/tinglysning/GetSalg?salgId={salgId}`
- **Method**: GET
- **Purpose**: 
  - Fetch property data including BFE number and sales list
  - Fetch detailed sale information for each sale ID
- **Caching**: Property data cached server-side in `data/properties.json` and `data/sales.json`
- **Data Includes**: Sale prices, dates, property area, transfer type, deed information
- **Rate Limiting**: 150ms delay between requests to avoid overwhelming the API

## File Structure

```
Real estate calculator/
├── index.html       # Main HTML with Vue template
├── styles.css       # Styling and layout
├── script.js        # Vue.js application logic
├── server.js        # Node.js/Express proxy server with caching
├── package.json     # Node.js dependencies and scripts
├── data/            # Cache directory
│   ├── stats.json      # Cached Boliga.dk statistics
│   ├── properties.json # Cached OIS.dk property data
│   └── sales.json      # Cached OIS.dk sale data
└── README.md        # Documentation
```

## Technologies Used

- **Vue.js 3**: Progressive JavaScript framework (loaded via CDN)
- **Node.js/Express**: Backend proxy server
- **HTML5**: Structure and semantic markup
- **CSS3**: Styling with modern features (Grid, Flexbox, animations)
- **Fetch API**: For making HTTP requests

## Vue.js Features

- **Reactive Data**: Two-way data binding with v-model
- **Conditional Rendering**: v-if for dynamic content display
- **List Rendering**: v-for for dynamic lists and results
- **Event Handling**: @click and @keypress.enter for user interactions
- **Dynamic Classes**: :class for conditional styling
- **Methods**: Organized business logic
- **Lifecycle Hooks**: mounted() for initialization

## Browser Support

Works in all modern browsers that support:
- ES6+ JavaScript
- Fetch API
- CSS Grid and Flexbox
- Vue.js 3

## Features Explained

### Market-Adjusted Pricing
The app calculates what historical sale prices would be worth in today's market:
1. **Fetch Market Data**: Downloads quarterly price statistics from Boliga.dk for the zip code
2. **Calculate Current Price**: Averages all quarters from current year (or uses latest from previous year)
3. **Find Historical Price**: Looks up monthly or yearly average price for the sale date
4. **Apply Adjustment**: Multiplies original sale price by `(current_price / historical_price)`
5. **Display Results**: Shows both original and adjusted prices with per m² calculations

### Filtering System
Three types of filters work together in real-time:

#### Size Range Filter
- Set minimum and/or maximum property size in m²
- Leave empty for no size restrictions
- Useful for comparing similar-sized properties

#### Transfer Type Filter
- Multiple checkboxes for different sale types
- Common types: "Almindeligt salg" (regular sale), "Familiehandel" (family transfer)
- Leave all unchecked to include all types
- Select multiple to compare different transfer scenarios

#### Percentile Trimming
- Enter a percentage (e.g., 5) to remove outliers
- Removes that percentage from both top and bottom of price distribution
- Example: 5% trim on 100 sales removes 5 cheapest and 5 most expensive
- Helps get more accurate average by excluding extreme outliers
- Valid range: 0-49%

### Average Price Display
Shows the filtered average adjusted price per m²:
- Updates in real-time as you change filters
- Calculated only from sales matching all active filters
- Uses market-adjusted prices, not original sale prices
- Prominently displayed at top of results section

### Sales Table
Displays all sales matching current filters with columns:
- **Address**: Full property address
- **Date**: Sale date (formatted in Danish)
- **Price**: Original sale price in DKK
- **Size**: Property size in m²
- **Price/m²**: Original price per square meter
- **Adjusted Price**: Today's equivalent value
- **Adjusted Price/m²**: Current market-adjusted value per m²
- **Transfer Type**: Type of sale transaction

## Example Use Cases

1. **Compare neighborhoods**: Select multiple streets to see market-adjusted prices across different locations
2. **Track market trends**: See how historical sales would be valued in today's market
3. **Filter by property size**: Analyze prices for specific size ranges (e.g., 100-150 m²)
4. **Exclude outliers**: Use percentile trimming to get more representative average prices
5. **Compare sale types**: Filter by transfer type to distinguish regular sales from family transfers
6. **Investment research**: Calculate current market value of historical sales for investment analysis
7. **Property-specific analysis**: View complete sales history with market adjustments for every property

## Notes

- Prices are displayed in DKK (Danish Kroner)
- Data availability depends on Boliga.dk and OIS.dk APIs
- **Caching**: Server caches API responses to improve performance and reduce API load
- **Progressive Enrichment**: Sales are enriched with market prices as they're fetched (visible in real-time)
- **Fetching sales data**: The app fetches sales for ALL addresses on selected streets
  - This may take time depending on the number of streets and addresses
  - A 150ms delay is added between requests to avoid overwhelming the API
  - Check the browser console for progress updates
- **Sales Filtering**: Sales without dates are automatically excluded from results
- **Price Calculation**: 
  - Uses yearly averages when monthly data unavailable
  - Falls back to previous year if current year has no data yet
  - More accurate than single-month comparisons
- **Real-time Updates**: All filters update the list and average instantly without refetching data

## Development

### Local Development
1. Install dependencies: `npm install`
2. Start dev server: `npm run dev`
3. Open `http://localhost:3000` in your browser

### Making Changes
- Edit `index.html` for structure and Vue template changes
- Edit `styles.css` for styling adjustments
- Edit `script.js` for Vue component logic and functionality modifications
- Edit `server.js` for API proxy endpoints and caching logic

### Technical Details
- No build process required - Vue 3 is loaded via CDN
- Server-side caching reduces API calls and improves performance
- Progressive data enrichment provides real-time feedback during loading
- Reactive filters apply instantly without server round-trips
- APIs used: Dataforsyningen (DAWA), Boliga.dk, OIS.dk

## Troubleshooting

### CORS Errors
If you see CORS errors in the console:
- Make sure you're running the app through `npm run dev`
- Do NOT open `index.html` directly in the browser
- The app must be served through the Node.js proxy at `http://localhost:3000`
- The proxy server adds necessary CORS headers for API requests

### Slow Loading
- First load may be slow as data is fetched and cached
- Subsequent loads will be faster due to server-side caching
- Large numbers of streets will take longer to process
- Check browser console for progress updates

### Missing Data
- Some properties may not have sales history in OIS.dk
- Market statistics may be unavailable for certain zip codes
- Sales without dates are automatically filtered out

### Cache Issues
If data seems stale or incorrect:
- Clear the cache by deleting files in the `data/` directory
- Restart the server with `npm run dev`
- Fresh data will be fetched on next request
