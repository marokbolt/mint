# Mint The Kitchen - WhatsApp Order Tracking

Real-time WhatsApp order management system for Mint The Kitchen. Captures daily meal orders and sales from 29 kitchen locations, automatically parses data, and stores it in Supabase.

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Variables
Create `.env` file:
```
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
SUPABASE_URL=your_supabase_url
SUPABASE_KEY=your_supabase_anon_key
PORT=3000
```

### 3. Run Locally
```bash
npm run dev
```

### 4. Deploy to Railway
- Push to GitHub
- Connect repository on Railway
- Add environment variables
- Deploy

## How It Works

**Site Managers:**
- Send daily WhatsApp message to Twilio sandbox number
- Message includes: Site code, date, meal orders & sales

**Backend:**
- Receives message via Twilio webhook
- Intelligently parses variable message formats
- Validates site code and extracts meal data
- Stores in Supabase database

**Dashboard:**
- Real-time message feed showing orders as they arrive
- Live summary by location
- Success rate tracking
- Open `demo-dashboard-mint.html` to view

## Message Format

Site managers send:
```
*Daily order pax and sales details*

*Date: 28/04/2026 Tuesday*
SITE-001

Breakfast order pax: 580
Breakfast sale: 556

Lunch order pax: 830
Lunch sale: 833

Dinner order pax: 420
Dinner sale: 443

Snacks order pax: 50
Snacks sale: 54
```

## API Endpoints

- `POST /webhook/whatsapp` - Receives WhatsApp messages from Twilio
- `GET /api/orders` - Returns latest orders (JSON)
- `GET /health` - Health check

## Database

Supabase PostgreSQL table: `orders`

Tracks:
- Date, Site Code, Client Name
- Orders & Sales for: Breakfast, Lunch, Dinner, Snacks, Middle Night, Eggs, Evening Snacks, Staff Lunch, Tea/Coffee
- Timestamp, Status, Phone Number

## File Structure

- `server.js` - Main backend server
- `package.json` - Dependencies
- `.env` - Environment variables
- `demo-dashboard-mint.html` - Live monitoring dashboard

## Support

For questions or issues, check the logs in Railway dashboard.

---

**Mint The Kitchen** - Nourishing Lives
