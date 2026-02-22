# Real Estate Price Calculator

A Vue.js web application to fetch and display property sales data for Danish real estate using OIS.dk API and Dataforsyningen address lookup.

## Features

- **Zip Code Search**: Enter a Danish zip code to fetch all available streets
- **Auto-populate Streets**: Fetch all street names from a zip code via Dataforsyningen API
- **Street Selection**: Select specific streets from the fetched list using checkboxes
- **Manual Street Entry**: Add custom street names manually if needed
- **Property Sales Data**: Automatically fetch all property sales from OIS.dk for all addresses on selected streets
- **Individual Sales History**: View property-by-property sales data with:
  - Sale dates and prices (formatted in DKK)
  - Property area and price per square meter
  - Property type and build year

## Architecture

This application uses a **Node.js/Express proxy server** to handle API requests. The Danish public APIs (OIS.dk and Dataforsyningen) don't support CORS headers, so they cannot be called directly from browsers. The proxy server:

- Runs on `localhost:3000`
- Serves the static frontend files
- Proxies API requests to external services
- Adds CORS headers to allow browser access

### API Endpoints

The backend proxy provides these endpoints:

- `GET /api/dawa/adresser` - Proxy to Dataforsyningen (address lookup)
- `GET /api/ois/salg` - Proxy to OIS.dk (property sales data)
- `POST /api/boligsiden/stats` - Proxy to Boligsiden (price statistics) [Currently not used]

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

3. **Add Manual Streets (Optional)**
   - Use the "Manual Street Entry" section to add custom street names
   - Click "+ Add Street" to add additional manual entries
   - Click "Remove" to delete manual street inputs

4. **Configure Options**
   - Select the address type from the dropdown
   - Choose the date range (from and to dates)

5. **Submit**
   - Click "Get Prices" to fetch the data
   - Results will display with:
     - Statistical price data by location
     - Individual property sales history from OIS.dk

## API Integration

The application integrates with three Danish APIs:

### 1. Dataforsyningen Address API
- **Endpoint**: `https://api.dataforsyningen.dk/adresser?postnr={zipcode}`
- **Method**: GET
- **Purpose**: Fetch all addresses and extract unique street names for a given zip code
- **Also used for**: Fetching specific addresses by street name for OIS.dk lookup

### 2. Boligsiden Statistics API
- **Endpoint**: `https://api.boligsiden.dk/cases/stats`
- **Method**: POST
- **Data Type**: `sold_per_area_price`
- **Purpose**: Fetch aggregate real estate price statistics and trends

### 3. OIS.dk Property Sales API
- **Endpoint**: `https://www.ois.dk/api/salg?adresse={address}`
- **Method**: GET
- **Purpose**: Fetch individual property sales history for each address on selected streets
- **Data includes**: Sale prices, dates, property area, price per m², property type, build year

### Boligsiden Request Format

```json
[
  {
    "locationType": "zip_code",
    "locationName": "8381",
    "type": "sold_per_area_price",
    "addressType": "villa and terraced house",
    "from": "2011-01-01",
    "to": "2026-01-19"
  }
]
```

## File Structure

```
Real estate calculator/
├── index.html       # Main HTML with Vue template
├── styles.css       # Styling and layout
├── script.js        # Vue.js application logic
└── README.md        # Documentation
```

## Technologies Used

- **Vue.js 3**: Progressive JavaScript framework (loaded via CDN)
- **HTML5**: Structure and semantic markup
- **CSS3**: Styling with modern features (Grid, Flexbox, animations)
- **Fetch API**: For making HTTP requests

## Vue.js Features

- **Reactive Data**: Two-way data binding with v-model
- **Conditional Rendering**: v-if for dynamic content display
- **List Rendering**: v-for for dynamic street inputs and results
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

### Summary Cards
Displays key metrics:
- Latest price per square meter
- Overall change from start to end of period
- Average price across all data points
- Year-over-year comparison

### Price Table
Shows detailed monthly data with:
- Time period
- Price per square meter
- Monthly price changes (absolute and percentage)
- Yearly price changes (absolute and percentage)

### Visual Indicators
- Green text: Positive changes (price increases)
- Red text: Negative changes (price decreases)

## Example Use Cases

1. **Compare neighborhoods**: Add multiple streets to see how prices vary by location
2. **Track trends**: Select different date ranges to analyze market trends
3. **Property types**: Compare villa prices vs. apartment prices
4. **Investment research**: Analyze historical data for investment decisions
5. **Property-specific analysis**: View individual sales history for every property on selected streets

## Notes

- Prices are displayed in DKK (Danish Kroner) per square meter
- Data availability depends on the Boligsiden and OIS.dk APIs
- Some locations may have limited or no data for certain periods
- **Fetching sales data**: The app fetches sales data for ALL addresses on selected streets from OIS.dk
  - This may take some time depending on the number of streets and addresses
  - A small delay (100ms) is added between requests to avoid overwhelming the API
  - Check the browser console for progress updates
- Sales data is displayed in a separate section below the price statistics

## Development

### Local Development
1. Install dependencies: `npm install`
2. Start dev server: `npm run dev`
3. Open `http://localhost:3000` in your browser

### Making Changes
- Edit `index.html` for structure and Vue template changes
- Edit `styles.css` for styling adjustments
- Edit `script.js` for Vue component logic and functionality modifications

### Technical Details
- No build process required - Vue 3 is loaded via CDN
- Uses `serve` package for local development server
- All three APIs (Dataforsyningen, Boligsiden, OIS.dk) are called from the client side
- CORS: Must be run through a web server, not opened directly as a file

## Troubleshooting

### CORS Errors
If you see CORS errors in the console:
- Make sure you're running the app through `npm run dev` (or another local server)
- Do NOT open `index.html` directly in the browser
- The app must be served from `http://localhost:3000` or similar

### Alternative: Using Python's Built-in Server
If you don't want to use npm:
```bash
# Python 3
python -m http.server 3000

# Python 2
python -m SimpleHTTPServer 3000
```
Then open `http://localhost:3000`
