import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { useMemo, useState } from 'react'
import { ScrollView } from 'react-native'
import { describeChannel, describeUser, listChannels, listUsers, parseChannelId, parseUserId } from './shared'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Option, Rule, Settings } from './shared'

const { Button, Card, Stack, TableRow, TableRowGroup, Text, TextInput } = Design

type Props = ComponentProps<PluginSettingsComponent<{ jsonStorage: Settings }>>

const MAX_RESULTS = 25

export default function SettingsComponent({ api: { jsonStorage } }: Props) {
	const rules = jsonStorage.use()?.channels ?? []
	// Arrays aren't deep-merged by jsonStorage.set, so this replaces the whole list.
	const setRules = (next: Rule[]) => jsonStorage.set({ channels: next })
	const setUsers = (channelId: string, userIds: string[]) =>
		setRules(rules.map(r => (r.channelId === channelId ? { ...r, userIds } : r)))

	// Listing every channel is the expensive part, so it is done once per screen visit.
	const [channels] = useState(listChannels)

	return (
		<ScrollView keyboardShouldPersistTaps="handled">
			<Page>
				{rules.length ? (
					rules.map(rule => (
						<ChannelCard
							key={rule.channelId}
							rule={rule}
							onUsers={ids => setUsers(rule.channelId, ids)}
							onRemove={() => setRules(rules.filter(r => r.channelId !== rule.channelId))}
						/>
					))
				) : (
					<TableRowGroup>
						<TableRow label="Brak kanałów" subLabel="Dodaj kanał poniżej." />
					</TableRowGroup>
				)}

				<Picker
					label="Dodaj kanał"
					placeholder="Nazwa kanału, ID albo link"
					parse={parseChannelId}
					describe={id => describeChannel(id).name}
					options={channels}
					taken={rules.map(r => r.channelId)}
					onPick={channelId => setRules([...rules, { channelId, userIds: [] }])}
				/>
			</Page>
		</ScrollView>
	)
}

function ChannelCard({
	rule,
	onUsers,
	onRemove,
}: {
	rule: Rule
	onUsers: (ids: string[]) => void
	onRemove: () => void
}) {
	const { name, guild } = describeChannel(rule.channelId)
	const [users] = useState(() => listUsers(rule.channelId))

	return (
		<Card>
			<Stack spacing={8}>
				<Text variant="text-md/semibold">{guild ? `${name} · ${guild}` : name}</Text>
				{rule.userIds.length ? (
					<TableRowGroup title="Ukryci">
						{rule.userIds.map(id => (
							<TableRow
								key={id}
								label={describeUser(id)}
								trailing={
									<Button
										variant="secondary"
										size="sm"
										text="Usuń"
										onPress={() => onUsers(rule.userIds.filter(u => u !== id))}
									/>
								}
							/>
						))}
					</TableRowGroup>
				) : (
					<Text variant="text-sm/medium" color="text-muted">
						Nikt nie jest tu jeszcze ukryty.
					</Text>
				)}
				<Picker
					label="Ukryj użytkownika"
					placeholder="Nazwa, ID albo @wzmianka"
					parse={parseUserId}
					describe={describeUser}
					options={users}
					taken={rule.userIds}
					onPick={id => onUsers([...rule.userIds, id])}
				/>
				<Button variant="destructive" size="sm" text="Usuń kanał" onPress={onRemove} />
			</Stack>
		</Card>
	)
}

/** Text field that takes a pasted ID / link, or searches the given options by name. */
function Picker({
	label,
	placeholder,
	parse,
	describe,
	options,
	taken,
	onPick,
}: {
	label: string
	placeholder: string
	parse: (input: string) => string | undefined
	describe: (id: string) => string
	options: Option[]
	taken: string[]
	onPick: (id: string) => void
}) {
	const [query, setQuery] = useState('')
	const pastedId = parse(query)
	const searching = query.trim().length > 0 && !pastedId
	const results = useMemo(() => {
		if (!searching) return []
		const q = query.trim().toLowerCase()
		return options
			.filter(
				o => !taken.includes(o.id) && (o.name.toLowerCase().includes(q) || o.sub?.toLowerCase().includes(q)),
			)
			.slice(0, MAX_RESULTS)
	}, [searching, query, options, taken])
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
					{results.length ? (
						results.map(o => <TableRow key={o.id} label={o.name} subLabel={o.sub} arrow onPress={() => pick(o.id)} />)
					) : (
						<TableRow label={`Wczytanych do wyboru: ${options.length}`} subLabel="Możesz też wkleić ID albo link." />
					)}
				</TableRowGroup>
			)}
		</Stack>
	)
}
