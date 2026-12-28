// Blocking and reporting someone in a group. Same as ui/BlockViews.kt in the Android app.
import { btn, confirmBox, h, live, sheet, toast } from './app.js'
import { Codes } from './core.js'
import { VERSION } from './news.js'

const TO = 'indiebuilds.in@gmail.com', REASONS = ['Threats or bullying', 'Sexual or hateful content', 'Misuses my location', "I don't know this person", 'Something else']
export const blockedPeople = c => { const l = (c.blocked ?? []).filter((b, i, a) => a.findIndex(x => (x.key ?? x.id) === (b.key ?? b.id)) === i); return l.length ? l.map(b => h('div.row', {}, h('span.grow.cut.sub', {}, 'Blocked: ' + b.name), h('button.accent', { type: 'button', onclick: () => live.unblock(c.code, b) }, h('b', {}, 'Unblock')))) : null }

/** `forget` tidies up what the person had sent. */
export function personMenu(c, p, forget) {
  const shut = () => { live.block(c.code, p); forget(p) }, d = sheet(p.name, h('div.stack', {}, btn('Block', () => { close(); ask() }, 'stop'), btn('Report', () => { close(); report() }))), close = () => { d.close(); d.remove() }
  const ask = () => confirmBox(`Block ${p.name}?`, Codes.isFriend(c.code) ? 'They are removed: you both stop seeing and hearing each other. You need a new code to connect again.' : 'You no longer see or hear them here, and get no messages or calls for help from them. They still see you while you share your location with this group. To stop that, leave the group.', 'Block', shut)
  const report = () => {
    const why = h('select', {}, REASONS.map(r => h('option', { value: r }, r))), too = h('input', { type: 'checkbox', checked: true })
    sheet(`Report ${p.name}?`, h('div.stack', {}, h('label.field', {}, 'What is it about?', why), h('label.row', {}, too, h('span', {}, 'Block them too')), h('p.sub', {}, "This opens an email to the makers of indieTrip. It has the person's name and number and the group's number, but no locations. You can add what happened. In an emergency, call the police.")), { ok: 'Write the email', save: () => { write(why.value); if (too.checked) shut() } })
  }
  // The seal is known by now, as the person is on the screen. The group's code isn't in the report: it would open the group.
  let group = ''; live.seal(c.code).then(s => { group = s.group })
  const write = why => {
    const a = h('a', { hidden: true, href: `mailto:${TO}?subject=${encodeURIComponent('indieTrip: report a person')}&body=${encodeURIComponent(`Reason: ${why}\n\nWhat happened:\n\n\n---\nName shown: ${p.name}\nPerson: ${p.id}\nGroup: ${group}\nindieTrip ${VERSION} (web)`)}` })
    document.body.append(a); a.click(); a.remove(); toast(`If no email opened, write to ${TO}`)
  }
}
