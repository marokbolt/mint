const express = require('express');
const twilio = require('twilio');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
app.use(express.urlencoded({ extended: true }));

// Twilio config
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const client = twilio(accountSid, authToken);

// Supabase config
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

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

  // Meal type patterns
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
    const orderMatch = body.match(
      new RegExp(mealType.keywords.join('|') + `(?:.*?)(?:order\\s*pax|order)\\s*[:\\-.]?\\s*(\\d+)`, 'i')
    );
    if (orderMatch) {
      const saleMatch = body.match(
        new RegExp(mealType.keywords.join('|') + `(?:.*?)sale\\s*[:\\-.]?\\s*(\\d+)`, 'i')
      );

      result.meals[mealType.name] = {
        order_pax: parseInt(orderMatch[1]) || 0,
        sale: parseInt(saleMatch ? saleMatch[1] : orderMatch[1]) || 0
      };
    }
  }

  if (Object.keys(result.meals).length === 0) {
    result.error = 'Could not parse any meal data';
  }

  return result;
}

// Insert into Supabase
async function insertOrder(data) {
  try {
    if (!LOCATIONS[data.site_code]) {
      throw new Error(`Invalid site code: ${data.site_code}`);
    }

    const clientName = LOCATIONS[data.site_code];

    const { error } = await supabase.from('orders').insert([
      {
        date: data.date,
        site_code: data.site_code,
        client_name: clientName,
        breakfast_order: data.meals['Breakfast']?.order_pax || null,
        breakfast_sale: data.meals['Breakfast']?.sale || null,
        lunch_order: data.meals['Lunch']?.order_pax || null,
        lunch_sale: data.meals['Lunch']?.sale || null,
        dinner_order: data.meals['Dinner']?.order_pax || null,
        dinner_sale: data.meals['Dinner']?.sale || null,
        snacks_order: data.meals['Snacks']?.order_pax || null,
        snacks_sale: data.meals['Snacks']?.sale || null,
        status: 'success'
      }
    ]);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Insert error:', error);
    throw error;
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
      return res.status(200).send('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    }

    // Insert into Supabase
    await insertOrder(parsed);
    console.log(`✓ Inserted: ${parsed.site_code} - ${parsed.date}`);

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

// GET orders (for dashboard)
app.get('/api/orders', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) throw error;
    res.json(data);
  } catch (error) {
    console.error('API error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Export for Vercel
module.exports = app;
