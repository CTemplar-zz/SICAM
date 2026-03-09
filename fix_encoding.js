const fs = require('fs');
const path = 'c:/SICAM/AndroidApp/app/src/main/assets/www/app.js';
let content = fs.readFileSync(path, 'utf8');

// Fix RUNSA instruction
content = content.replace(/Click en â€œSÃ­â€  o â€œNoâ€  para filtrar/g, 'Click en Si o No para filtrar');

// Fix Species Title
content = content.replace(/Especies producidas \(NÂº productores\)/g, 'Especies producidas (Nro productores)');

// Fix Species pretty labels (if still broken)
content = content.replace(/PacÃº/g, 'Pacu');
content = content.replace(/SurubÃ­/g, 'Surubi');

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed encoding in app.js');
