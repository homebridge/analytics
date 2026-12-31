const ICONS_URL = 'https://raw.githubusercontent.com/homebridge/plugins/latest/';

// `icon` is a path in homebridge/plugins, such as "icons/homebridge-example.png". Most plugins have none
export function getPluginIcon(plugin) {
  return plugin?.icon ? ICONS_URL + plugin.icon : null;
}
