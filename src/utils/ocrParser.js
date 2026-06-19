/**
 * OCR Parser utility for parsing handwritten/printed ledger lines.
 * Parses lines in format:
 * - 1. mohan 1000 paid 500
 * - 2. venkatesh 200 paid 500
 * - 3. sudhakar 3000
 */
export const parseLedgerText = (text) => {
  if (!text) return [];

  // Split text by parentheses if they exist, otherwise split by newlines
  let items = [];
  if (text.includes('(') && text.includes(')')) {
    const matches = text.match(/\(([^)]+)\)/g);
    if (matches && matches.length > 0) {
      items = matches.map(m => m.replace(/[()]/g, '').trim());
    } else {
      items = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    }
  } else {
    items = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  }

  const results = [];
  
  // Regex to match:
  // - Optional index (e.g. "1.", "2)", "3 -")
  // - Customer Name (alphabetic characters and spaces)
  // - Bill amount (first number)
  // - Optional payment indicator (e.g. "paid", "p", "rec") and payment amount (second number)
  const entryRegex = /^\s*(?:\d+[\s\.\)-]*)?\s*([a-zA-Z\s]+?)\s+(\d+)(?:\s+(?:paid|p|rec|received|bal|balance)\s+(\d+))?\s*$/i;

  items.forEach((item, index) => {
    const match = item.match(entryRegex);
    if (match) {
      const name = match[1].trim();
      const billAmount = parseFloat(match[2]) || 0;
      const amountPaid = parseFloat(match[3]) || 0;
      const balance = billAmount - amountPaid;

      results.push({
        id: `parsed-${Date.now()}-${index}`,
        name: name.replace(/\b\w/g, c => c.toUpperCase()), // capitalize words
        billAmount,
        amountPaid,
        balance,
        status: 'pending' // 'pending', 'confirmed', 'skipped'
      });
    } else {
      // If regex match fails, let's try a fallback: extract name and any numbers
      // E.g. "sudhakar 3000" might fail if there are special characters.
      // Let's do a basic split: split by spaces and try to find numbers
      const words = item.split(/\s+/);
      const numbers = words.filter(w => /^\d+$/.test(w)).map(Number);
      const nameWords = words.filter(w => /^[a-zA-Z]+$/.test(w));
      
      if (nameWords.length > 0 && numbers.length > 0) {
        const name = nameWords.join(' ');
        const billAmount = numbers[0] || 0;
        const amountPaid = numbers[1] || 0;
        const balance = billAmount - amountPaid;
        
        results.push({
          id: `parsed-${Date.now()}-${index}`,
          name: name.replace(/\b\w/g, c => c.toUpperCase()),
          billAmount,
          amountPaid,
          balance,
          status: 'pending'
        });
      }
    }
  });

  return results;
};
