# Quick Start Guide

## The CORS Issue
The error you saw happens because you were opening the HTML file directly in the browser (`file://` protocol). The APIs don't allow requests from this origin.

## Solution: Run a Local Server

I've set up a local development server for you. The server is now running!

## Access the Application

**Open your browser and go to:**
```
http://localhost:3000
```

## What I Set Up

1. Created `package.json` with the `serve` package
2. Installed dependencies (`npm install`)
3. Started the dev server (`npm run dev`)

## Next Time You Need to Start the Server

```bash
npm run dev
```

## Alternative Options

If you don't want to use npm, you can use Python's built-in server:

```bash
# Python 3
python -m http.server 3000

# Python 2
python -m SimpleHTTPServer 3000
```

Then open `http://localhost:3000`

## Stopping the Server

Press `Ctrl+C` in the terminal where the server is running.

---

**The server is running now - just open http://localhost:3000 in your browser!**
