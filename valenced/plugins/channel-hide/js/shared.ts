import { Stores } from '@valenced/discord/flux'

export interface Rule {
	userId: string
	channelIds: string[]
}

export interface Settings {
	rules: Rule[]
}

const stores = Stores as Record<string, any>

export function getChannel(id: string | undefined): any {
	return id ? stores.ChannelStore?.getChannel?.(id) : undefined
}

export function getUser(id: string | undefined): any {
	return id ? stores.UserStore?.getUser?.(id) : undefined
}

/** Hidden in the channel itself, or in a thread / forum post under it. */
export function isHidden(rules: Rule[] | undefined, userId: string | undefined, channelId: string | undefined): boolean {
	if (!rules?.length || !userId || !channelId) return false
	const rule = rules.find(r => r.userId === userId)
	if (!rule?.channelIds.length) return false
	if (rule.channelIds.includes(channelId)) return true
	const parentId = getChannel(channelId)?.parent_id
	return !!parentId && rule.channelIds.includes(parentId)
}

export function describeUser(id: string): string {
	const user = getUser(id)
	if (!user) return `Nieznany użytkownik (${id})`
	return user.globalName && user.globalName !== user.username ? `${user.globalName} (@${user.username})` : `@${user.username}`
}

export function describeChannel(id: string): { name: string; guild?: string } {
	const channel = getChannel(id)
	if (!channel) return { name: `Nieznany kanał (${id})` }
	const guild = channel.guild_id ? stores.GuildStore?.getGuild?.(channel.guild_id)?.name : undefined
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
	sub: string
}

/** Users Discord has loaded (friends, server members seen so far). */
export function searchUsers(query: string): Option[] {
	const q = query.trim().toLowerCase()
	const users: any[] = Object.values(stores.UserStore?.getUsers?.() ?? {})
	return users
		.filter(u => !u.bot && (u.username?.toLowerCase().includes(q) || u.globalName?.toLowerCase().includes(q)))
		.map(u => ({ id: u.id, name: u.globalName ?? u.username, sub: `@${u.username}` }))
}

// Text, announcement, forum and media channels.
const MESSAGE_TYPES = new Set([0, 5, 15, 16])

/** Channels of every server the user is in. */
export function listChannels(): Option[] {
	const guilds: any[] = Object.values(stores.GuildStore?.getGuilds?.() ?? {})
	const out: Option[] = []
	for (const guild of guilds) {
		const selectable = stores.GuildChannelStore?.getChannels?.(guild.id)?.SELECTABLE
		const channels: any[] = selectable
			? selectable.map((entry: any) => entry.channel ?? entry)
			: Object.values(stores.ChannelStore?.getMutableGuildChannelsForGuild?.(guild.id) ?? {})
		for (const channel of channels)
			if (channel && MESSAGE_TYPES.has(channel.type)) out.push({ id: channel.id, name: `#${channel.name}`, sub: guild.name })
	}
	return out
}
