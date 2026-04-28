const express = require('express');
const twilio = require('twilio');
const { GoogleAuth } = require('google-auth-library');
const { google } = require('googleapis');
require('dotenv').config();

const app = express();
app.use(express.urlencoded({ extended: true }));

// Twilio config
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const client = twilio(accountSid, authToken);

// Google Sheets config
const auth = new GoogleAuth({
  keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
  scopes: ['https://www.googleapis.com/auth/spreadsheets']
});
const sheets = google.sheets({ version: 'v4', auth });
const SHEET_ID = process.env.GOOGLE_SHEET_ID;

// Location mapping
const LOCATIONS = {
  'SITE-001': 'BOSCH AUTOMOTIVE ELECTRONICS INDIA PVT LTD',
  'SITE-002': 'BOSCH GLOBAL SOFTWARE PRIVATE LIMITED (360)',
  'SITE-003': 'BOSCH GLOBAL SOFTWARE PRIVATE LIMITED (KOR)',
  'SITE-004': 'BOSCH GLOBAL SOFTWARE PRIVATE LIMITED (ADU-623)',
  'SITE-005': 'BOSCH Ltd, Bidadi',
  'SITE-006': 'BOSCH REXROTH (INDIA) PRIVATE LIMITED',
  'SITE-007': 'ASHIRVAD PIPES PVT LTD 26',
  'SITE-008': 'ASHIRVAD PIPES PVT LTD 26B',
  'SITE-009': 'ASHIRVAD PIPES PVT LTD 5B',
  'SITE-010': 'ASHIRVAD PIPES PVT LTD 6B',
  'SITE-011': 'ASHIRVAD PIPES PVT LTD 32 & 9C',
  'SITE-012': 'ASHIRVAD PIPES PVT LTD (Plumbing School)',
  'SITE-013': 'ASHIRVAD PIPES PVT LTD 16E',
  'SITE-014': 'CONTINENTAL AUTOMOTIVE COMPONENTS PVT LTD',
  'SITE-015': 'Keenfinty India PVT LTD',
  'SITE-016': 'M/S MEDREICH LTD ,R & D',
  'SITE-017': 'MOMENTIVE PERFORMANCE MATERIALS (INDIA) PVT LTD',
  'SITE-018': 'MOOG CONTROLS (INDIA) PVT LTD',
  'SITE-019': 'Moog Technology',
  'SITE-020': 'Ola Electric Technologies Private Limited',
  'SITE-021': 'OTIS Elevator Company LTD',
  'SITE-022': 'Sabic',
  'SITE-023': 'SANSERA ENGINEERING LTD PLANT 1',
  'SITE-024': 'SANSERA ENGINEERING LTD PLANT 2',
  'SITE-025': 'SANSERA ENGINEERING LTD PLANT 3',
  'SITE-026': 'SANSERA ENGINEERING LTD PLANT 8',
  'SITE-027': 'SANSERA ENGINEERING LTD PLANT 9',
  'SITE-028': 'SHREETRONICS ENTERPRISES LLP(Momentive)',
  'SITE-029': 'SKF ENGINEERING LUBRUCATION INDIA PVT LTD (Global)'
};

// Smart message parser
function parseMessage(body) {
  const result = {
    site_code: null,
    date: null,
    meals: {},
    raw_message: body,
    error: null
  };

  // Extract site code (mandatory)
  const siteMatch = body.match(/SITE-\d{3}/i);
  if (!siteMatch) {
    result.error = 'No site code found (SITE-001 to SITE-029 required)';
    return result;
  }
  result.site_code = siteMatch[0].toUpperCase();

  // Extract date
  const dateMatch = body.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (dateMatch) {
    result.date = dateMatch[1];
  }

  // Meal type patterns - case insensitive, handles variations
  const mealPatterns = [
    { keywords: ['breakfast', 'b"fast', 'bfast'], name: 'Breakfast' },
    { keywords: ['lunch'], name: 'Lunch' },
    { keywords: ['dinner'], name: 'Dinner' },
    { keywords: ['snacks'], name: 'Snacks' },
    { keywords: ['middle night', 'middlenight'], name: 'Middle Night' },
    { keywords: ['eggs'], name: 'Eggs' },
    { keywords: ['evening snacks'], name: 'Evening Snacks' },
    { keywords: ['staff lunch'], name: 'Staff Lunch' },
    { keywords: ['tea', 'coffee'], name: 'Tea/Coffee' }
  ];

  // Parse each meal type
  for (const mealType of mealPatterns) {
    const pattern = new RegExp(
      mealType.keywords.map(k => k.replace(/"/g, '"?')).join('|') +
      `(?:.*?)(?:order\\s*pax|order)\\s*[:\\-.]?\\s*(\\d+)`,
      'gi'
    );

    const orderMatch = body.match(pattern);
    if (orderMatch) {
      const orderNum = body.match(
        new RegExp(mealType.keywords.join('|') + `(?:.*?)(?:order\\s*pax|order)\\s*[:\\-.]?\\s*(\\d+)`, 'i')
      );
      if (orderNum) {
        const saleMatch = body.match(
          new RegExp(mealType.keywords.join('|') + `(?:.*?)sale\\s*[:\\-.]?\\s*(\\d+)`, 'i')
        );

        result.meals[mealType.name] = {
          order_pax: parseInt(orderNum[1]) || 0,
          sale: parseInt(saleMatch ? saleMatch[1] : orderNum[1]) || 0
        };
      }
    }
  }

  if (Object.keys(result.meals).length === 0) {
    result.error = 'Could not parse any meal data';
  }

  return result;
}

// Update Google Sheet
async function updateSheet(data) {
  try {
    if (!LOCATIONS[data.site_code]) {
      throw new Error(`Invalid site code: ${data.site_code}`);
    }

    const clientName = LOCATIONS[data.site_code];
    const timestamp = new Date().toISOString();

    // Prepare row with all meal types
    const mealOrder = [
      data.date || '',
      data.site_code,
      clientName,
      data.meals['Breakfast']?.order_pax || '',
      data.meals['Breakfast']?.sale || '',
      data.meals['Lunch']?.order_pax || '',
      data.meals['Lunch']?.sale || '',
      data.meals['Dinner']?.order_pax || '',
      data.meals['Dinner']?.sale || '',
      data.meals['Snacks']?.order_pax || '',
      data.meals['Snacks']?.sale || '',
      data.meals['Middle Night']?.order_pax || '',
      data.meals['Middle Night']?.sale || '',
      data.meals['Eggs']?.order_pax || '',
      data.meals['Eggs']?.sale || '',
      data.meals['Evening Snacks']?.order_pax || '',
      data.meals['Evening Snacks']?.sale || '',
      data.meals['Staff Lunch']?.order_pax || '',
      data.meals['Staff Lunch']?.sale || '',
      data.meals['Tea/Coffee']?.order_pax || '',
      data.meals['Tea/Coffee']?.sale || '',
      timestamp,
      'Success'
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: 'Daily Data!A:Z',
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [mealOrder] }
    });

    return { success: true };
  } catch (error) {
    console.error('Sheet update error:', error);
    throw error;
  }
}

// Log error
async function logError(error, phoneNumber, messageBody) {
  try {
    const errorRow = [
      new Date().toISOString(),
      phoneNumber,
      error,
      messageBody.substring(0, 100)
    ];

    await sheets.spreadsheets.values.append({
      spreadsheetId: SHEET_ID,
      range: 'Errors!A:D',
      valueInputOption: 'USER_ENTERED',
      requestBody: { values: [errorRow] }
    });
  } catch (err) {
    console.error('Error logging failed:', err);
  }
}

// Webhook endpoint
app.post('/webhook/whatsapp', async (req, res) => {
  try {
    const phoneNumber = req.body.From || 'unknown';
    const messageBody = req.body.Body || '';

    console.log(`[${new Date().toISOString()}] Message from ${phoneNumber}`);

    // Parse message
    const parsed = parseMessage(messageBody);

    // Check for errors
    if (parsed.error) {
      console.log(`Parse error: ${parsed.error}`);
      await logError(parsed.error, phoneNumber, messageBody);
      return res.status(200).send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    }

    // Update sheet
    await updateSheet(parsed);
    console.log(`✓ Updated: ${parsed.site_code} - ${parsed.date}`);

    res.status(200).send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  } catch (error) {
    console.error('Webhook error:', error);
    res.status(200).send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✓ Mint The Kitchen - Server running on port ${PORT}`);
  console.log(`✓ Webhook: POST /webhook/whatsapp`);
  console.log(`✓ API: GET /api/orders`);
});
