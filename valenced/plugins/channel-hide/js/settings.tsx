import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { useMemo, useState } from 'react'
import { ScrollView } from 'react-native'
import {
	describeChannel,
	describeUser,
	getUser,
	listChannels,
	parseChannelId,
	parseUserId,
	searchUsers,
} from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Option, Rule, Settings } from './shared'

const { Button, Card, Stack, TableRow, TableRowGroup, Text, TextInput } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

const MAX_RESULTS = 25

export default function SettingsComponent({ api: { jsonStorage } }: Props) {
	const rules = jsonStorage.use()?.rules ?? []
	// Fresh channel list each time the screen opens.
	useState(() => {
		channelCache = undefined
	})
	// Arrays aren't deep-merged by jsonStorage.set, so this replaces the whole list.
	const setRules = (next: Rule[]) => jsonStorage.set({ rules: next })
	const updateRule = (userId: string, channelIds: string[]) =>
		setRules(rules.map(r => (r.userId === userId ? { ...r, channelIds } : r)))

	return (
		<ScrollView keyboardShouldPersistTaps="handled">
			<Page>
				{rules.length ? (
					rules.map(rule => (
						<RuleCard
							key={rule.userId}
							rule={rule}
							onChannels={ids => updateRule(rule.userId, ids)}
							onRemove={() => setRules(rules.filter(r => r.userId !== rule.userId))}
						/>
					))
				) : (
					<TableRowGroup>
						<TableRow label="Brak użytkowników" subLabel="Dodaj użytkownika poniżej." />
					</TableRowGroup>
				)}

				<Picker
					label="Dodaj użytkownika"
					placeholder="Nazwa, ID albo @wzmianka"
					parse={parseUserId}
					describe={id => (getUser(id) ? describeUser(id) : `Użytkownik ${id}`)}
					search={searchUsers}
					taken={rules.map(r => r.userId)}
					onPick={userId => setRules([...rules, { userId, channelIds: [] }])}
				/>
			</Page>
		</ScrollView>
	)
}

function RuleCard({
	rule,
	onChannels,
	onRemove,
}: {
	rule: Rule
	onChannels: (ids: string[]) => void
	onRemove: () => void
}) {
	return (
		<Card>
			<Stack spacing={8}>
				<Text variant="text-md/semibold">{describeUser(rule.userId)}</Text>
				{rule.channelIds.length ? (
					<TableRowGroup title="Ukryty na">
						{rule.channelIds.map(id => {
							const { name, guild } = describeChannel(id)
							return (
								<TableRow
									key={id}
									label={name}
									subLabel={guild}
									trailing={
										<Button
											variant="secondary"
											size="sm"
											text="Usuń"
											onPress={() => onChannels(rule.channelIds.filter(c => c !== id))}
										/>
									}
								/>
							)
						})}
					</TableRowGroup>
				) : (
					<Text variant="text-sm/medium" color="text-muted">
						Nie jest jeszcze nigdzie ukryty.
					</Text>
				)}
				<Picker
					label="Dodaj kanał"
					placeholder="Nazwa kanału, ID albo link"
					parse={parseChannelId}
					describe={id => describeChannel(id).name}
					search={searchChannels}
					taken={rule.channelIds}
					onPick={id => onChannels([...rule.channelIds, id])}
				/>
				<Button variant="destructive" size="sm" text="Usuń użytkownika" onPress={onRemove} />
			</Stack>
		</Card>
	)
}

// Listing every channel is the expensive part, so it is done once per settings screen visit.
let channelCache: Option[] | undefined
function searchChannels(query: string): Option[] {
	channelCache ??= listChannels()
	const q = query.trim().toLowerCase()
	return channelCache.filter(c => c.name.toLowerCase().includes(q) || c.sub.toLowerCase().includes(q))
}

/** Text field that takes a pasted ID / link, or searches by name. */
function Picker({
	label,
	placeholder,
	parse,
	describe,
	search,
	taken,
	onPick,
}: {
	label: string
	placeholder: string
	parse: (input: string) => string | undefined
	describe: (id: string) => string
	search: (query: string) => Option[]
	taken: string[]
	onPick: (id: string) => void
}) {
	const [query, setQuery] = useState('')
	const pastedId = parse(query)
	const searching = query.trim().length > 0 && !pastedId
	const results = useMemo(
		() => (searching ? search(query).filter(o => !taken.includes(o.id)).slice(0, MAX_RESULTS) : []),
		[searching, query, taken],
	)
	const pick = (id: string) => {
		onPick(id)
		setQuery('')
	}

	return (
		<Stack>
			<TextInput label={label} placeholder={placeholder} value={query} onChange={setQuery} isClearable />
			{pastedId && (
				<TableRowGroup>
					<TableRow
						label={describe(pastedId)}
						subLabel={taken.includes(pastedId) ? 'Już jest na liście' : undefined}
						arrow={!taken.includes(pastedId)}
						onPress={taken.includes(pastedId) ? undefined : () => pick(pastedId)}
					/>
				</TableRowGroup>
			)}
			{searching && (
				<TableRowGroup title={results.length ? 'Wyniki' : 'Brak wyników'}>
					{results.map(o => (
						<TableRow key={o.id} label={o.name} subLabel={o.sub} arrow onPress={() => pick(o.id)} />
					))}
				</TableRowGroup>
			)}
		</Stack>
	)
}
