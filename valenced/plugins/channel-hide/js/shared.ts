import { Stores } from '@valenced/discord/flux'

export interface Rule {
	channelId: string
	userIds: string[]
}

export interface Settings {
	channels: Rule[]
}

const stores = Stores as Record<string, any>

const call = (store: string, method: string, ...args: unknown[]): any => {
	try {
		return stores[store]?.[method]?.(...args)
	} catch {
		return undefined
	}
}

export const getChannel = (id: string | undefined): any => (id ? call('ChannelStore', 'getChannel', id) : undefined)
export const getUser = (id: string | undefined): any => (id ? call('UserStore', 'getUser', id) : undefined)

/** Hidden in the channel itself, or in a thread / forum post under it. */
export function isHidden(rules: Rule[] | undefined, userId: string | undefined, channelId: string | undefined): boolean {
	if (!rules?.length || !userId || !channelId) return false
	const parentId = getChannel(channelId)?.parent_id
	return rules.some(r => (r.channelId === channelId || r.channelId === parentId) && r.userIds.includes(userId))
}

export function describeUser(id: string): string {
	const user = getUser(id)
	if (!user) return `Użytkownik ${id}`
	return user.globalName && user.globalName !== user.username ? `${user.globalName} (@${user.username})` : `@${user.username}`
}

export function describeChannel(id: string): { name: string; guild?: string } {
	const channel = getChannel(id)
	if (!channel) return { name: `Kanał ${id}` }
	const guild = channel.guild_id ? call('GuildStore', 'getGuild', channel.guild_id)?.name : undefined
	return { name: `#${channel.name ?? id}`, guild }
}

/** A pasted user ID or `<@id>` mention. */
export function parseUserId(input: string): string | undefined {
	return input.trim().match(/^<?@?!?(\d{17,20})>?$/)?.[1]
}

/**
 * Channel ID from a pasted ID, attachment link (`/attachments/<channel>/<attachment>/...`)
 * or message link (`discord.com/channels/<guild or @me>/<channel>/...`).
 */
export function parseChannelId(input: string): string | undefined {
	const text = input.trim()
	if (/^\d{17,20}$/.test(text)) return text
	return (
		text.match(/\/attachments\/(\d{17,20})\//)?.[1] ??
		text.match(/discord(?:app)?\.com\/channels\/(?:@me|\d{17,20})\/(\d{17,20})/)?.[1]
	)
}

export interface Option {
	id: string
	name: string
	sub?: string
}

const ids = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter(v => typeof v === 'string') : value && typeof value === 'object' ? Object.keys(value) : []

/** Server IDs, tried several ways since store methods differ between Discord versions. */
function guildIds(): string[] {
	for (const [store, method] of [
		['GuildStore', 'getGuildIds'],
		['GuildStore', 'getGuilds'],
		['SortedGuildStore', 'getFlattenedGuildIds'],
		['SortedGuildStore', 'guildIds'],
	] as const) {
		const found = ids(call(store, method))
		if (found.length) return found
	}
	return []
}

// Text, announcement, forum and media channels.
const MESSAGE_TYPES = new Set([0, 5, 15, 16])

/** Channels of every server the user is in. */
export function listChannels(): Option[] {
	const out: Option[] = []
	for (const guildId of guildIds()) {
		const guild = call('GuildStore', 'getGuild', guildId)?.name ?? guildId
		const selectable = call('GuildChannelStore', 'getChannels', guildId)?.SELECTABLE
		const channels: any[] = selectable
			? selectable.map((entry: any) => entry.channel ?? entry)
			: Object.values(call('ChannelStore', 'getMutableGuildChannelsForGuild', guildId) ?? {})
		for (const channel of channels)
			if (channel && MESSAGE_TYPES.has(channel.type)) out.push({ id: channel.id, name: `#${channel.name}`, sub: guild })
	}
	return out
}

function messageAuthors(channelId: string): string[] {
	const messages = call('MessageStore', 'getMessages', channelId)
	const list: any[] = messages?._array ?? messages?.toArray?.() ?? []
	return list.map(m => m?.author?.id).filter(Boolean)
}

/** Users to pick from: authors of loaded messages in the channel first, then anyone else Discord has loaded. */
export function listUsers(channelId: string): Option[] {
	const seen = new Set<string>()
	const out: Option[] = []
	const add = (id: string) => {
		if (seen.has(id)) return
		seen.add(id)
		const user = getUser(id)
		if (!user || user.bot) return
		out.push({ id, name: user.globalName ?? user.username, sub: `@${user.username}` })
	}

	for (const id of messageAuthors(channelId).reverse()) add(id)
	for (const id of ids(call('UserStore', 'getUsers'))) add(id)
	for (const id of ids(call('RelationshipStore', 'getFriendIDs'))) add(id)
	for (const id of ids(call('RelationshipStore', 'getRelationships'))) add(id)
	const guildId = getChannel(channelId)?.guild_id
	if (guildId) for (const id of ids(call('GuildMemberStore', 'getMemberIds', guildId))) add(id)
	return out
}
