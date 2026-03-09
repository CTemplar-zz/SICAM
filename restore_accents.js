const fs = require('fs');
const paths = [
    'c:/SICAM/app.js',
    'c:/SICAM/AndroidApp/app/src/main/assets/www/app.js'
];

const fixes = [
    { from: 'Pacu', to: 'Pacú' },
    { from: 'Surubi', to: 'Surubí' },
    { from: 'Sindicacto', to: 'Sindicato' }, // bonus fix for typo
    { from: 'acuicola', to: 'acuícola' },
    { from: 'informacion', to: 'información' },
    { from: 'especie', to: 'especie' } // ensure no broken chars around it
];

paths.forEach(p => {
    if (fs.existsSync(p)) {
        let content = fs.readFileSync(p, 'utf8');
        fixes.forEach(f => {
            const re = new RegExp(f.from, 'g');
            content = content.replace(re, f.to);
        });
        // Also fix the chart footnote which I simplified to ASCII
        content = content.replace(/Click en Si o No para filtrar/g, 'Click en "Sí" o "No" para filtrar');

        fs.writeFileSync(p, content, 'utf8');
        console.log(`Updated and saved ${p} as UTF-8`);
    }
});
