# Desktop inspector and window links

In the SEC report, open **Inspector**. Choose Left, Right, Above or Below. Drag the size control, or focus it and use the arrow keys, Home and End. Reset restores Right at 25%. Side panels use 20–42% of workspace width with a 17rem minimum. Horizontal panels use the chosen percentage of viewport height as a ceiling. Existing small-screen and print rules remain in place.

Choose **Workspaces** to save the arrangement. History and templates remember the inspector edge, size and per-panel link groups. Templates without a position use the default.

For two screens, use **Workspaces → Open another workspace**. Move it to the second display using the browser. In **Windows**, choose **Send A** on one screen and **Follow A** on the other. Use B for a separate pair. Use one sender per channel. With multiple senders the last selection received wins. Set Off to disconnect. Joining a channel requests the current selection. Windows otherwise remain independent, even if they use the same local Research link group.

Only a public security key (CIK, exchange and ticker) or a cleared selection travels over the same-origin browser channel for this report snapshot and cutoff. The receiving window validates the key against its own report. Its selected function and independent inspector stay in place. To follow within a window, select the same Research and Inspector link group. No channel is saved in templates. Leaving or reloading the document or disabling terminal tools stops the link.

## Developer evidence

YEL-UI-004, YEL-UI-005, YEL-UI-006, YEL-UI-007, YEL-UI-020 and YEL-UI-021. Run `node tests/test_panel_dock.cjs` and `python3 tests/browser_panel_dock.py http://127.0.0.1:9328/` against the local browser_financials fixture. [Synthetic 1440px example](design/review/panel-dock.png). Two browser pages exercised at 1280, 1440, 1920, 2560 and 3440 pixels on both fixture and archived SEC data. The original width cap prevented resizing at 3440 and was removed before rerunning.

The named inspector can be docked. Physical screen placement, arbitrary rearrangement of other modules, cross-device restore, native assistive technology, full parity and independent acceptance remain open.
