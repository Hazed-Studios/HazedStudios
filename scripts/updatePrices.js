import { createClient } from '@supabase/supabase-js';

// Run with:  node --env-file=.env scripts/updatePrices.js
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
if (!supabaseUrl || !supabaseKey) {
  console.error('Missing VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function updatePrices() {
  console.log('Updating prices in Supabase to 700 (sale from 1200)...');
  const { data, error } = await supabase
    .from('products')
    .update({ price: 700, old_price: 1200 })
    .eq('name', 'Polo Linen Shirt — Natural Linen')
    .select();

  if (error) {
    console.error('Error updating Natural Linen:', error.message);
  } else {
    console.log('Updated Natural Linen:', data);
  }

  const { data: data2, error: error2 } = await supabase
    .from('products')
    .update({ price: 700, old_price: 1200 })
    .eq('name', 'Polo Linen Shirt — Baby Blue')
    .select();

  if (error2) {
    console.error('Error updating Baby Blue:', error2.message);
  } else {
    console.log('Updated Baby Blue:', data2);
  }

  // Also catch all rows
  const { data: allData, error: allError } = await supabase
    .from('products')
    .update({ price: 700, old_price: 1200 })
    .neq('id', 0)
    .select();
    
  if (allError) {
    console.error('Error updating all:', allError.message);
  } else {
    console.log('Updated all products to 700:', allData);
  }
}

updatePrices();
