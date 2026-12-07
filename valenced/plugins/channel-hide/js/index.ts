import { getModules } from '@valenced/modules/finders'
import { withName } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import SettingsComponent from './settings'
import { isHidden } from './shared'
import type { Settings } from './shared'

interface MessageRow {
	type: number
	message?: { authorId?: string; channelId: string }
}

interface ChatManager {
	prototype: {
		createRow(row: MessageRow): unknown
	}
}

// The ChatManager.createRow hook comes from Hide Blocked Messages by Palm (https://github.com/PalmDevs),
// valenced-community-plugins, GPL-3.0: https://github.com/Valenced/valenced-community-plugins/tree/main/plugins/hide-blocked-messages
// The chat row is just not rendered. Nothing is sent to Discord, and other users see no difference.
export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: {
		load: true,
		default: { channels: [] },
	},
	start({ cleanup, jsonStorage }) {
		cleanup(
			getModules(withName<ChatManager>('ChatManager'), ChatManager => {
				cleanup(
					instead(ChatManager.prototype, 'createRow', function (this: unknown, args, original) {
						const [row] = args
						// 1 = normal message row
						if (row?.type === 1 && isHidden(jsonStorage.cache?.channels, row.message?.authorId, row.message?.channelId))
							return
						return Reflect.apply(original, this, args)
					}),
				)
			}),
		)
	},
	SettingsComponent,
})
