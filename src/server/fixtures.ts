import type { Attachment, Author, Guild, Message } from '../shared/model.ts'

export const authors: Author[] = [
  { id: '101', name: 'OLDCOOT', kind: 'human', initials: 'OC', color: 0 },
  { id: '102', name: 'Luna', kind: 'human', initials: 'LN', color: 1 },
  { id: '103', name: 'Stoner Joe', kind: 'bot', initials: 'SJ', color: 2 },
  { id: '104', name: 'Server Relay', kind: 'webhook', initials: 'SR', color: 3 },
  { id: '105', name: 'Moss', kind: 'human', initials: 'MS', color: 4 },
  { id: '106', name: 'Patch Notes', kind: 'bot', initials: 'PN', color: 5 },
  { id: '107', name: 'Harbor', kind: 'human', initials: 'HB', color: 6 },
]

export const guilds: Guild[] = [
  {
    id: '10001', name: 'OCJ Productions', initials: 'OC',
    channels: [
      { id: '10011', name: 'general', category: 'COMMUNITY', kind: 'text', readable: true, description: 'Community chat, updates, and the occasional detour.' },
      { id: '10012', name: 'announcements', category: 'COMMUNITY', kind: 'announcement', readable: true, description: 'Server news and community announcements.' },
      { id: '10013', name: 'screenshots', category: 'COMMUNITY', kind: 'text', readable: true, description: 'Builds, sightings, and moments from the server.' },
      { id: '10014', name: 'rust-chat', category: 'GAME SERVERS', kind: 'text', readable: true, description: 'Chat and planning for the Rust crew.' },
      { id: '10015', name: 'valheim-chat', category: 'GAME SERVERS', kind: 'text', readable: true, description: 'Expeditions, mead, and the long way home.' },
      { id: '10016', name: 'server-relay', category: 'GAME SERVERS', kind: 'text', readable: true, description: 'Automated server notices and reports.' },
      { id: '10017', name: 'moderator-notes', category: 'STAFF', kind: 'text', readable: false, description: 'The fixture bot does not have access to this channel.' },
    ],
  },
  {
    id: '20001', name: 'Joe’s Workshop', initials: 'JW',
    channels: [
      { id: '20011', name: 'workbench', category: 'WORKSHOP', kind: 'text', readable: true, description: 'Experiments and notes from the workshop.' },
      { id: '20012', name: 'bot-testing', category: 'WORKSHOP', kind: 'text', readable: true, description: 'Disposable bot messages for testing filters.' },
      { id: '20013', name: 'weekend-build', category: 'PROJECTS', kind: 'thread', readable: true, description: 'A fixture thread with its own independent message scope.' },
    ],
  },
]

const image: Attachment = { name: 'pine-ridge-outpost.webp', kind: 'image', size: 'Image', url: '/fixtures/pine-ridge-outpost.webp' }
const file: Attachment = { name: 'weekend-build-checklist.txt', kind: 'file', size: '1.2 KB' }
const generalHead: { author: number; content: string; attachment?: Attachment; embed?: Message['embed']; pinned?: boolean; edited?: boolean }[] = [
  { author: 0, content: 'Weekend build night is on for Saturday at 8 PM. Drop your ideas here and I’ll put a short plan together.', pinned: true },
  { author: 1, content: 'Finally got the lookout finished at Pine Ridge. The lanterns make it much easier to find after dusk.', attachment: image },
  { author: 2, content: 'The weekend event has been added to the schedule. Here are the details for anyone joining.', embed: { title: 'Community Build Night', description: 'Saturday · 8:00 PM ET\nMeet at the north gate and bring spare wood.', footer: 'Stoner Joe Events' } },
  { author: 3, content: 'Nightly backup finished for the community worlds. All three snapshots passed verification.' },
  { author: 4, content: 'I left a fresh stack of wood in the chest by the north gate. Help yourselves!', edited: true },
  { author: 6, content: 'Here’s the checklist from last time. I marked the supplies we already have.', attachment: file },
  { author: 1, content: 'If you’re coming in late, follow the lantern trail from the main road.' },
  { author: 5, content: 'The community rules have been refreshed. Pinned copies are in each game channel.' },
  { author: 0, content: 'Quick reminder: screenshots go in #screenshots so we can find them later.' },
  { author: 3, content: 'Relay copied this literal label: <strong>Maintenance window</strong>.' },
]

const notes = [
  'Dropped a few spare tools by the workshop entrance.',
  'I can take the north trail if someone wants to meet me at the lookout.',
  'The map marker is fixed. It should point to the right camp now.',
  'That fog made the run back much more interesting than expected.',
  'The restart window is posted for this evening.',
  'Count me in for the next supply run. I’ve got room to carry more.',
  'I updated the route and left the older path on the map for reference.',
  'The test notification came through on my end.',
  'Great session tonight. Thanks to everybody who helped finish the roof.',
  'The backup finished. I’ll check the next snapshot on Monday.',
  'Someone left a cart at the bridge. It’s back by the workshop now.',
  'The weekend supplies have been sorted into the marked chests.',
]

export function fixtureMessages(channel: string, channelIndex: number, now: number): Message[] {
  const size = channel === '10011' ? 156 : 31 + (channelIndex % 5) * 6
  return Array.from({ length: size }, (_, index) => {
    const head = channel === '10011' ? generalHead[index] : undefined
    const timestamp = now - (index < 12 ? (index + 1) * 384_000 : (index - 10) * 24_000_000)
    const id = ((BigInt(timestamp - 1_420_070_400_000) << 22n) + BigInt(channelIndex)).toString()
    const author = authors[head?.author ?? (index + channelIndex) % authors.length]
    const periodicAttachment: Attachment | undefined = index % 23 === 12 ? image : index % 13 === 10 ? file
      : index % 19 === 16 ? { name: 'camp-voice-note.ogg', kind: 'audio', size: '42 KB' }
        : index % 27 === 18 ? { name: 'north-gate-walkthrough.mp4', kind: 'video', size: '5.4 MB' } : undefined
    const attachment = head?.attachment ?? (!head ? periodicAttachment : undefined)
    return {
      id, channelId: channel, author,
      timestamp: new Date(timestamp).toISOString(),
      content: head?.content ?? (index % 29 === 14 ? 'The channel topic was updated.' : notes[(index + channelIndex * 3) % notes.length]),
      pinned: head?.pinned ?? index % 29 === 0,
      edited: head?.edited ?? index % 11 === 4,
      type: index % 29 === 14 ? 'system' : 'default',
      attachments: attachment ? [attachment] : [],
      embed: head?.embed ?? (index % 17 === 16 ? { title: 'Server status report', description: 'All scheduled jobs ran successfully.', footer: 'Fixture monitoring' } : undefined),
    }
  })
}
