// npm test
import test from 'node:test'; import assert from 'node:assert/strict';
import { parseTicket, isBooking, missing } from '../public/parse.js';
import { mailText } from '../mail.mjs';
const now = new Date('2026-12-27T12:00');
const pick = (t, ...k) => Object.fromEntries(k.map(x => [x, t[x]]));

test('BookMyShow style email', () => {
  const html = `<html><head><style>.a{color:red}</style></head><body><table><tr><td>Your booking is confirmed!</td></tr><tr><td>Booking ID <b>WKJ7T2Q</b></td></tr><tr><td>Dune: Part Three (UA16+)</td></tr><tr><td>English, IMAX 2D</td></tr><tr><td>Fri, 18 Dec, 2026 | 06:30 AM</td></tr><tr><td>Orbit Cinemas: Whitefield, Bengaluru</td></tr><tr><td>SCREEN 1</td></tr><tr><td>RECLINER - H12, H13</td></tr><tr><td>Quantity 2</td></tr><tr><td>Ticket price Rs. 1,200.00</td></tr><tr><td>Convenience fees Rs. 70.80</td></tr><tr><td>Amount Paid Rs. 1,270.80</td></tr></table></body></html>`;
  const text = mailText(html), t = parseTicket(text, { subject: 'Your tickets for Dune: Part Three', from: 'BookMyShow <tickets@bookmyshow.example>', now });
  assert.ok(isBooking('Your tickets', text));
  assert.deepEqual(pick(t, 'title', 'lang', 'format', 'date', 'time', 'screen', 'seats', 'bookingId', 'source', 'price'), { title: 'Dune: Part Three', lang: 'English', format: 'IMAX', date: '2026-12-18', time: '06:30', screen: '1', seats: ['H12', 'H13'], bookingId: 'WKJ7T2Q', source: 'BookMyShow', price: 1271 });
  assert.match(t.theatre, /Orbit Cinemas/); assert.deepEqual(missing(t), []);
});
test('District style message', () => {
  const t = parseTicket('Booking confirmed\nMovie: Drishyam 3\nMalayalam 2D\n23 May 2026, 6:45 PM\nVenue: Lakeview Cineplex, Koramangala\nAudi 4\nSeats: H12, H13\nOrder ID: 88213049\nTotal paid ₹540', { from: 'noreply@district.in', now });
  assert.deepEqual(pick(t, 'title', 'date', 'time', 'theatre', 'city', 'screen', 'seats', 'source', 'price'), { title: 'Drishyam 3', date: '2026-05-23', time: '18:45', theatre: 'Lakeview Cineplex', city: 'Koramangala', screen: '4', seats: ['H12', 'H13'], source: 'District', price: 540 });
});
test('Counter ticket', () => {
  const t = parseTicket('GALAXY TALKIES, MALLESHWARAM\nKANTARA (U/A)\nKANNADA 2D\nDate: 02-10-2022 Show: 09:30 PM\nScreen: 1 Seat No: H12\nTotal Rs. 150.00\nTicket No: 48213907', { now });
  assert.deepEqual(pick(t, 'title', 'lang', 'date', 'time', 'theatre', 'city', 'seats', 'price', 'source'), { title: 'Kantara', lang: 'Kannada', date: '2022-10-02', time: '21:30', theatre: 'Galaxy Talkies', city: 'Malleshwaram', seats: ['H12'], price: 150, source: 'Counter' });
});
test('One-line SMS without a year', () => {
  const t = parseTicket('Your BookMyShow booking WQ81ZKP is confirmed. Tickets for Peddi on 4 Jun, 07:00 AM at PVR Orion Mall. Seats: G12. Booking ID: WQ81ZKP', { now });
  assert.equal(t.title, 'Peddi'); assert.equal(t.date, '2026-06-04'); assert.equal(t.time, '07:00'); assert.deepEqual(t.seats, ['G12']); assert.equal(t.theatre, 'PVR Orion Mall');
});
test('Chain names stay whole', () => { const t = parseTicket('RRR (UA)\nPVR: Orion Mall, Bengaluru\nSeats: G11', { now }); assert.equal(t.title, 'RRR'); assert.equal(t.theatre, 'PVR Orion Mall'); assert.equal(t.city, 'Bengaluru'); });
test('Offers and cancellations are ignored', () => { assert.equal(isBooking('50% off this weekend', 'Grab a deal on movies'), false); assert.equal(isBooking('Your ticket is cancelled', 'booking seat H12'), false); });
