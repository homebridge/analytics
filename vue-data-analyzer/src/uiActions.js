// The Homebridge UI shows this page in an iframe. With actions=true in the address, it listens for these messages and opens
// its own windows. It only sends that for an admin, and older versions never do.
export function canAskUi(win = window) {
  return win.parent !== win && new URLSearchParams(win.location.search).get('actions') === 'true';
}

// The address of the UI is different for each person, so this goes to any parent. It only has the name of a public plugin.
// The UI decides what happens, and nothing is installed before the person agrees to it there.
export function askUi(action, plugin, win = window) {
  win.parent.postMessage({ type: 'homebridge-plugin', action, name: plugin.name, movedTo: plugin.movedTo || null }, '*');
}
