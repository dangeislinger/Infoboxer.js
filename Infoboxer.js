/**
 * Infoboxer.js
 *
 * Adds an "Infobox it!" link next to "Edit summary (Briefly describe your
 * changes)" in the "Save your changes" dialog (VisualEditor / source mode).
 * Clicking it:
 *   1. sets the edit summary to "++infobox" (replacing any existing text)
 *   2. unchecks "Watch this page" (leaves it unchecked if already unchecked;
 *      the watch-expiry dropdown is not touched)
 *   3. clicks "Show preview"
 *
 * Runs only on English Wikipedia, main namespace (articles).
 *
 * INSTALL: paste into [[Special:MyPage/common.js]] (works in every skin,
 * including Vector 2022), save, then hard-refresh (Ctrl+Shift+R).
 *
 * IF IT BREAKS after a Wikipedia UI change, adjust the SELECTORS block below.
 * To find the right ones: open the save dialog, right-click the element,
 * choose Inspect, and look for a stable class (ve-ui-... or oo-ui-...) or a
 * name attribute. In the console, `ve.init.target.saveDialog` shows the
 * dialog object used by the primary code paths.
 *
 * ---------------------------------------------------------------------------
 * HOW THE SCRIPT IS ORGANIZED (read this first)
 * ---------------------------------------------------------------------------
 *   A. Guard clause ........ exits immediately on the wrong wiki or namespace.
 *   B. Constants ........... the summary text, link text and CSS class name.
 *   C. SELECTORS ........... every CSS selector used, in one place for repairs.
 *   D. Helper functions .... one small function per action:
 *        getSaveDialog()    - fetches VisualEditor's save-dialog object
 *        setSummary()       - fills in the edit summary
 *        uncheckWatch()     - unchecks "Watch this page"
 *        clickShowPreview() - triggers "Show preview"
 *        onInfoboxItClick() - runs the three actions above in order
 *        addLink()          - inserts the "Infobox it!" link into the dialog
 *   E. MutationObserver .... notices when the save dialog appears and calls
 *                            addLink() so the link is added each time.
 *
 * TECHNICAL BACKGROUND
 *   - VisualEditor builds its dialogs with OOUI, Wikimedia's UI toolkit.
 *     OOUI "widgets" are JavaScript objects that wrap the real HTML elements.
 *     Calling a widget method (e.g. setValue, setSelected) is the preferred
 *     way to change a field because it fires the same change events a real
 *     user action would. Plain HTML manipulation is used only as a fallback.
 *   - `mw` is MediaWiki's global JavaScript object; `$` is jQuery; `ve` is the
 *     VisualEditor global. All three are already loaded on Wikipedia pages
 *     where the editor is in use, so nothing needs to be imported.
 */

// Wrap everything in an immediately-invoked function expression (IIFE) so the
// variables and functions below stay private and cannot collide with other
// user scripts or Wikipedia's own globals.
( function () {
	// Strict mode turns silent JavaScript mistakes (such as using an
	// undeclared variable) into visible errors, which makes bugs easier to find.
	'use strict';

	// ---- A. GUARD CLAUSE ---------------------------------------------------
	// Only run on English Wikipedia, and only on articles (namespace 0).
	// wgDBname is the wiki's internal database name ("enwiki" = English
	// Wikipedia). wgNamespaceNumber is 0 for articles, 1 for Talk pages,
	// 2 for User pages, and so on. If either test fails, `return` exits the
	// whole script and nothing else below ever runs.
	if ( mw.config.get( 'wgDBname' ) !== 'enwiki' || mw.config.get( 'wgNamespaceNumber' ) !== 0 ) {
		return;
	}

	// ---- B. CONSTANTS ------------------------------------------------------
	// The text placed in the edit summary box when the link is clicked.
	var SUMMARY_TEXT = '++infobox';
	// A CSS class name given to the wrapper around our link. It is used to
	// detect whether the link has already been added to the current dialog,
	// so that it is never inserted twice.
	var LINK_CLASS = 'infobox-it-link';
	// The visible text of the link, as specified in the acceptance criteria.
	var LINK_TEXT = 'Infobox it!';

	// ---- C. SELECTORS (edit here if Wikipedia changes its markup) ----------
	// A CSS selector is a pattern that finds elements on the page. All the
	// patterns the script depends on are listed here so that, if Wikipedia
	// redesigns the dialog, only this block needs to be updated.
	var SELECTORS = {
		// The "Edit summary (Briefly describe your changes)" label.
		summaryLabel: '.ve-ui-mwSaveDialog-summaryLabel',
		// Fallback: first field-layout header label inside the save dialog.
		summaryLabelFallback: '.ve-ui-mwSaveDialog .oo-ui-fieldLayout-header .oo-ui-labelElement-label',
		// Fallback: the summary textarea.
		summaryTextarea: '.ve-ui-mwSaveDialog textarea',
		// Fallback: the watch checkbox.
		watchCheckbox: '.ve-ui-mwSaveDialog input[name="wpWatchthis"]',
		// Fallback: any dialog button (matched by its text).
		dialogButton: '.oo-ui-window .oo-ui-actionWidget .oo-ui-buttonElement-button'
	};
	// -------------------------------------------------------------------------

	// ---- D. HELPER FUNCTIONS -----------------------------------------------

	/**
	 * Returns VisualEditor's save-dialog object, or null if it does not exist
	 * yet (for example, before the editor has loaded or the dialog has opened).
	 * Each `&&` stops at the first missing piece, so this never throws an
	 * error when part of the chain is undefined. The `|| null` at the end
	 * turns "undefined/false" into a clean null.
	 */
	function getSaveDialog() {
		return ( window.ve && ve.init && ve.init.target && ve.init.target.saveDialog ) || null;
	}

	/**
	 * Replaces the contents of the edit summary box with SUMMARY_TEXT.
	 */
	function setSummary() {
		// Get the dialog object (may be null).
		var dialog = getSaveDialog();
		// PRIMARY PATH: if the dialog exposes its summary input widget, use
		// the widget's own setValue() method. This fires the normal change
		// events, so VisualEditor knows the summary was updated. setValue()
		// replaces whatever text was there, which is the desired behavior.
		if ( dialog && dialog.editSummaryInput && dialog.editSummaryInput.setValue ) {
			dialog.editSummaryInput.setValue( SUMMARY_TEXT );
			// Done; skip the fallback below.
			return;
		}
		// FALLBACK PATH: find the first textarea in the save dialog, set its
		// value directly, then manually fire "input" and "change" events so
		// that any listeners (and OOUI itself) notice the new value.
		$( SELECTORS.summaryTextarea ).first()
			.val( SUMMARY_TEXT )
			.trigger( 'input' )
			.trigger( 'change' );
	}

	/**
	 * Ensures the "Watch this page" checkbox is unchecked. If it is already
	 * unchecked it is left alone. The watch-expiry dropdown is never touched
	 * directly (VisualEditor itself disables it when the box is unchecked,
	 * as the second screenshot shows).
	 */
	function uncheckWatch() {
		// Shortcut to VisualEditor's editing target object (may be undefined).
		var target = window.ve && ve.init && ve.init.target;
		// VisualEditor keeps its save-dialog checkboxes in a lookup table keyed
		// by form-field name. "wpWatchthis" is MediaWiki's name for the
		// "Watch this page" checkbox.
		var widget = target && target.checkboxesByName && target.checkboxesByName.wpWatchthis;
		// PRIMARY PATH: the OOUI checkbox widget was found and has the methods
		// we need.
		if ( widget && widget.setSelected && widget.isSelected ) {
			// Only change it if it is currently checked; this is what keeps an
			// already-unchecked box unchecked.
			if ( widget.isSelected() ) {
				// setSelected(false) unchecks the box and fires change events,
				// which also disables the watch-expiry dropdown.
				widget.setSelected( false );
			}
			// Done; skip the DOM fallback below.
			return;
		}
		// DOM fallback.
		// First try finding the checkbox directly by its name attribute.
		var $box = $( SELECTORS.watchCheckbox );
		// If that found nothing, look for a field row in the dialog whose
		// visible text contains "Watch this page" (case-insensitive), then
		// take the first checkbox inside that row.
		if ( !$box.length ) {
			$box = $( '.ve-ui-mwSaveDialog .oo-ui-fieldLayout' )
				.filter( function () {
					return /Watch this page/i.test( $( this ).text() );
				} )
				.find( 'input[type="checkbox"]' )
				.first();
		}
		// If a checkbox was found and it is currently checked, click it once
		// with a real DOM click (so the page's normal click handlers run).
		// If it is already unchecked, do nothing.
		if ( $box.length && $box.prop( 'checked' ) ) {
			$box[ 0 ].click();
		}
	}

	/**
	 * Triggers the dialog's "Show preview" action.
	 */
	function clickShowPreview() {
		// Get the dialog object (may be null).
		var dialog = getSaveDialog();
		// try/catch so that, if the primary approach throws an error, we fall
		// through to the DOM fallback instead of failing outright.
		try {
			// PRIMARY PATH: ask the dialog to run its "preview" action, the
			// same action the "Show preview" button runs when clicked.
			if ( dialog && dialog.executeAction ) {
				dialog.executeAction( 'preview' );
				// Done; skip the fallback below.
				return;
			}
		} catch ( e ) {
			// Fall through to the DOM fallback.
		}
		// FALLBACK PATH: look through all the dialog's action buttons, keep
		// the one whose trimmed text is exactly "Show preview", and click it.
		$( SELECTORS.dialogButton ).filter( function () {
			return $.trim( $( this ).text() ) === 'Show preview';
		} ).first()[ 0 ].click();
	}

	/**
	 * Click handler for the "Infobox it!" link. Runs the three actions in the
	 * order required by the acceptance criteria.
	 * @param {jQuery.Event} e The click event.
	 */
	function onInfoboxItClick( e ) {
		// The link's href is "#"; stop the browser from following it, which
		// would otherwise scroll the page to the top or change the URL.
		e.preventDefault();
		// Step 1: put "++infobox" in the edit summary.
		setSummary();
		// Step 2: make sure "Watch this page" is unchecked.
		uncheckWatch();
		// Step 3: click "Show preview". The setTimeout with a delay of 0 ms
		// defers it until the current event has finished, giving OOUI a
		// moment to process the changes made in steps 1 and 2 before the
		// preview is requested.
		// Let OOUI finish its change handlers before triggering the preview.
		setTimeout( clickShowPreview, 0 );
	}

	/**
	 * Inserts the "Infobox it!" link to the right of the "Edit summary"
	 * label, if the dialog is open and the link is not already there.
	 */
	function addLink() {
		// If our wrapper already exists anywhere on the page, the link has
		// already been added to the current dialog, so do nothing.
		if ( $( '.' + LINK_CLASS ).length ) {
			return; // Already added to the current dialog.
		}
		// Find the "Edit summary" label using the primary selector.
		var $label = $( SELECTORS.summaryLabel ).first();
		// If that failed, try the fallback selector.
		if ( !$label.length ) {
			$label = $( SELECTORS.summaryLabelFallback ).first();
		}
		// If neither matched, the save dialog is not open yet; exit quietly.
		// The observer below will call this function again on the next page
		// change.
		if ( !$label.length ) {
			return; // Dialog not open yet.
		}
		// Build the clickable link: an <a> element pointing at "#" (so it
		// looks and behaves like a link), with the visible text, and our
		// click handler attached.
		var $link = $( '<a>' )
			.attr( 'href', '#' )
			.text( LINK_TEXT )
			.on( 'click', onInfoboxItClick );
		// Wrap the link in a <span> that carries our marker class (used by
		// the duplicate check above), add a left margin of 1em so it does not
		// touch the label text, and shrink the font slightly to match the
		// small "(Briefly describe your changes)" text. Then append the span
		// to the end of the label, which places it on the same line, to the
		// right of the label text.
		$( '<span>' )
			.addClass( LINK_CLASS )
			.css( { marginLeft: '1em', fontSize: '0.9em' } )
			.append( $link )
			.appendTo( $label );
	}

	// ---- E. WATCHING FOR THE DIALOG TO APPEAR ------------------------------
	// The save dialog does not exist when the page loads; VisualEditor creates
	// it only when "Publish changes..." is clicked, and may rebuild it later.
	// A MutationObserver is a browser feature that reports changes to the
	// page's HTML, so we can add the link whenever the dialog shows up.

	// `pending` is a flag that prevents running addLink() many times in a
	// single burst of page changes.
	var pending = false;
	// Create the observer. The function below runs whenever the page's HTML
	// changes in a way we asked to be told about (see observe() below).
	var observer = new MutationObserver( function () {
		// If a check is already scheduled, ignore this notification.
		if ( pending ) {
			return;
		}
		// Mark a check as scheduled.
		pending = true;
		// requestAnimationFrame waits until the browser is about to draw the
		// next frame. By then the burst of changes has finished, so we run
		// addLink() once instead of dozens of times.
		requestAnimationFrame( function () {
			// Clear the flag so future changes can schedule a new check.
			pending = false;
			// Try to add the link (does nothing if the dialog is not open
			// or the link is already present).
			addLink();
		} );
	} );
	// Start observing the whole page body. `childList: true` reports elements
	// being added or removed; `subtree: true` extends that to every element
	// nested anywhere inside the body, not just its direct children.
	observer.observe( document.body, { childList: true, subtree: true } );
}() );
