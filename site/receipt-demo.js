// PrintSmart Arena — Live Website Interactive Receipt Printer Demo
'use strict';

(function () {
  var root = document.getElementById('siteReceiptDemo');
  if (!root || !window.PrintSmartReceipt) return;

  var mode = 'bw'; // 'bw' | 'colour' | 'both'
  var addBinding = false;
  var printer = null;

  function buildData() {
    var items = [];
    if (mode === 'bw' || mode === 'both') {
      items.push({ name: 'Notes Ch.3 (B/W, 12p)', quantity: 1, price: 24, lineTotal: 24 });
    }
    if (mode === 'colour' || mode === 'both') {
      items.push({ name: 'Diagram Sheet (Colour)', quantity: 1, price: 10, lineTotal: 10 });
    }
    var finishing = addBinding ? [{ id: 'binding', label: 'Spiral Binding', price: 20 }] : [];
    return {
      store: 'Sharma Xerox & Print',
      address: 'Walk-in · Parul Gate',
      counter: mode === 'colour' ? 'Counter 2 - Colour' : 'Counter 1 - B/W',
      date: 'Token receipt · Live demo',
      orderNumber: mode === 'colour' ? '019' : mode === 'both' ? '020' : '018',
      paymentMethod: 'UPI / CASH',
      items: items,
      finishing: finishing,
      currency: '₹',
      message: 'Files auto-delete in 1h · PrintSmart Arena',
      presets: [
        {
          id: 'bw',
          label: 'B/W ₹24',
          active: mode === 'bw',
          onClick: function () { mode = 'bw'; refresh(); },
        },
        {
          id: 'colour',
          label: 'Colour ₹10',
          active: mode === 'colour',
          onClick: function () { mode = 'colour'; refresh(); },
        },
        {
          id: 'both',
          label: 'Split ₹34',
          active: mode === 'both',
          onClick: function () { mode = 'both'; refresh(); },
        },
        {
          id: 'bind',
          label: '+Binding',
          active: addBinding,
          onClick: function () { addBinding = !addBinding; refresh(); },
        },
      ],
    };
  }

  function refresh() {
    if (printer) printer.setData(buildData(), false);
  }

  printer = window.PrintSmartReceipt.mount(root, Object.assign({ autoPrint: true }, buildData()));
})();
