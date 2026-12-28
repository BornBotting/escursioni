// node --test test/   (nomi inventati)
const test = require('node:test'), assert = require('node:assert');
const { interpreta, unisci, gruppo, converti } = require('../interprete.js');
const OGGI = new Date(2026, 11, 28);
const nomi = r => r.righe.map(x => x.nome + (x.persone > 1 ? '×' + x.persone : '') + (x.nota ? ' [' + x.nota + ']' : ''));
const caso = (nome, testo, titolo, giorno, attesi, ignorate = 0) => test(nome, () => {
  const r = interpreta(testo, OGGI);
  assert.deepStrictEqual([r.titolo, r.giorno, nomi(r), r.ignorate.length], [titolo, giorno, attesi, ignorate], JSON.stringify(r));
});
caso('messaggio tipico', 'ETNA 29\nMaria\nLuca cugino\nPaola d’anna\nPietro d’Agata +2\nCapace', 'Etna', '2026-12-29', ['Maria', 'Luca cugino', 'Paola d’anna', 'Pietro d’Agata×3', 'Capace']);
caso('modificato in coda', 'ETNA 29\nMaria\nCapace Modificato 17:42', 'Etna', '2026-12-29', ['Maria', 'Capace']);
caso('data completa e numeri', '🌋 Escursione Etna domenica 3 gennaio ore 9:00\n1. Maria\n2) Luca +1\n3 - Paola\n4.', 'Escursione Etna', '2027-01-03', ['Maria', 'Luca×2', 'Paola']);
caso('data con barra', 'Zingaro 15/01\n- Maria\n- Luca (vegetariano)\n✅ Paola x3', 'Zingaro', '2027-01-15', ['Maria', 'Luca [vegetariano]', 'Paola×3']);
caso('data con anno', 'Etna 29/12/26\nMaria', 'Etna', '2026-12-29', ['Maria']);
caso('giorno già passato va al mese dopo', 'Vendicari 5\nMaria', 'Vendicari', '2027-01-05', ['Maria']);
caso('31 salta i mesi corti', 'Etna 31\nMaria', 'Etna', '2026-12-31', ['Maria']);
caso('più nomi per riga', 'ETNA 29\nMaria e Luca\nPaola + Pietro\nAnna, Marco, Sara\nLuisa, porta il cane', 'Etna', '2026-12-29', ['Maria', 'Luca', 'Paola', 'Pietro', 'Anna', 'Marco', 'Sara', 'Luisa [porta il cane]']);
caso('tutto minuscolo', 'etna 29\nmaria e luca\npaola +2 bambini', 'etna', '2026-12-29', ['maria', 'luca', 'paola×3 [+2 bambini]']);
caso('forse e lista d’attesa', 'ETNA 29\nMaria\nLuca forse\nPaola?\nLista d’attesa:\nPietro', 'Etna', '2026-12-29', ['Maria', 'Luca [forse]', 'Paola [forse]', 'Pietro [lista d’attesa]']);
caso('chiacchiere segnalate', 'Ciao a tutti!\nETNA 29\nMaria\nRitrovo ore 9 al piazzale\nTotale: 1\nhttps://maps.app.goo.gl/x', 'Etna', '2026-12-29', ['Maria'], 4);
caso('intestazione WhatsApp', '[28/12/26, 17:42] Anna Rossi: ETNA 29\nMaria\n[28/12/26, 17:50] Luca Bianchi: Paola +1', 'Etna', '2026-12-29', ['Maria', 'Paola×2']);
caso('solo nomi', 'Maria\nLuca\nPaola', '', null, ['Maria', 'Luca', 'Paola']);
caso('nomi che somigliano ad altro', 'ETNA 29\nMarta\nGrazia\nGrazie Rossi\nDomenica\nElena\nEdo', 'Etna', '2026-12-29', ['Marta', 'Grazia', 'Grazie Rossi', 'Domenica', 'Elena', 'Edo']);
caso('titolo, riga data, partecipanti', 'Valle del Bove\nDomenica 3 gennaio\n\nPartecipanti:\nMaria\nLuca 2 persone', 'Valle del Bove', '2027-01-03', ['Maria', 'Luca×2']);
caso('nome tutto maiuscolo', 'MARIA\nLUCA', '', null, ['MARIA', 'LUCA']);
caso('screenshot con nome della chat e data a capo', '— Gruppo Trekking\nEscursione Etna domenica 3\n\ngennaio\n\n1. Maria\n2. Luca +1', 'Escursione Etna', '2027-01-03', ['Maria', 'Luca×2']);
caso('vuoto', '', '', null, []);
test('unisci conserva le spunte e non cancella nessuno', () => {
  const r = unisci([{ id: 'a', nome: 'Maria', persone: 1, nota: 'cane', presente: true }, { id: 'b', nome: 'Luca', persone: 1, nota: '' }], interpreta('maria +1\nPaola', OGGI).righe);
  assert.deepStrictEqual(r.map(x => [x.nome, x.persone, x.nota, !!x.presente, x.stato]), [['Maria', 2, 'cane', true, ''], ['Paola', 1, '', false, 'nuovo'], ['Luca', 1, '', false, 'tolto']]);
});
test('gruppo: una persona per ogni +, riducendo escono prima i vuoti', () => {
  assert.deepStrictEqual(gruppo({ nome: 'Pietro', persone: 3 }).altri, [{ nome: '' }, { nome: '' }]);
  assert.deepStrictEqual(gruppo({ nome: 'Pietro', persone: 2, altri: [{ nome: '' }, { nome: 'Sara', presente: true }] }).altri, [{ nome: 'Sara', presente: true }]);
  assert.deepStrictEqual(gruppo({ nome: 'Pietro', persone: 1, altri: [{ nome: 'Sara' }] }).altri, []);
});
test('liste già salvate: la spunta di gruppo passa a ognuno', () => {
  assert.deepStrictEqual(converti({ nome: 'Pietro', persone: 3, presente: true }).altri.map(a => a.presente), [true, true]);
  assert.deepStrictEqual(converti({ nome: 'Maria', persone: 1, presente: true }).altri, []);
});
