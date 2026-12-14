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
 */
( function () {
	'use strict';

	// Only English Wikipedia, only articles (namespace 0).
	if ( mw.config.get( 'wgDBname' ) !== 'enwiki' || mw.config.get( 'wgNamespaceNumber' ) !== 0 ) {
		return;
	}

	var SUMMARY_TEXT = '++infobox';
	var LINK_CLASS = 'infobox-it-link';
	var LINK_TEXT = 'Infobox it!';

	// ---- SELECTORS (edit here if Wikipedia changes its markup) -------------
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

	function getSaveDialog() {
		return ( window.ve && ve.init && ve.init.target && ve.init.target.saveDialog ) || null;
	}

	function setSummary() {
		var dialog = getSaveDialog();
		if ( dialog && dialog.editSummaryInput && dialog.editSummaryInput.setValue ) {
			dialog.editSummaryInput.setValue( SUMMARY_TEXT );
			return;
		}
		$( SELECTORS.summaryTextarea ).first()
			.val( SUMMARY_TEXT )
			.trigger( 'input' )
			.trigger( 'change' );
	}

	function uncheckWatch() {
		var target = window.ve && ve.init && ve.init.target;
		var widget = target && target.checkboxesByName && target.checkboxesByName.wpWatchthis;
		if ( widget && widget.setSelected && widget.isSelected ) {
			if ( widget.isSelected() ) {
				widget.setSelected( false );
			}
			return;
		}
		// DOM fallback.
		var $box = $( SELECTORS.watchCheckbox );
		if ( !$box.length ) {
			$box = $( '.ve-ui-mwSaveDialog .oo-ui-fieldLayout' )
				.filter( function () {
					return /Watch this page/i.test( $( this ).text() );
				} )
				.find( 'input[type="checkbox"]' )
				.first();
		}
		if ( $box.length && $box.prop( 'checked' ) ) {
			$box[ 0 ].click();
		}
	}

	function clickShowPreview() {
		var dialog = getSaveDialog();
		try {
			if ( dialog && dialog.executeAction ) {
				dialog.executeAction( 'preview' );
				return;
			}
		} catch ( e ) {
			// Fall through to the DOM fallback.
		}
		$( SELECTORS.dialogButton ).filter( function () {
			return $.trim( $( this ).text() ) === 'Show preview';
		} ).first()[ 0 ].click();
	}

	function onInfoboxItClick( e ) {
		e.preventDefault();
		setSummary();
		uncheckWatch();
		// Let OOUI finish its change handlers before triggering the preview.
		setTimeout( clickShowPreview, 0 );
	}

	function addLink() {
		if ( $( '.' + LINK_CLASS ).length ) {
			return; // Already added to the current dialog.
		}
		var $label = $( SELECTORS.summaryLabel ).first();
		if ( !$label.length ) {
			$label = $( SELECTORS.summaryLabelFallback ).first();
		}
		if ( !$label.length ) {
			return; // Dialog not open yet.
		}
		var $link = $( '<a>' )
			.attr( 'href', '#' )
			.text( LINK_TEXT )
			.on( 'click', onInfoboxItClick );
		$( '<span>' )
			.addClass( LINK_CLASS )
			.css( { marginLeft: '1em', fontSize: '0.9em' } )
			.append( $link )
			.appendTo( $label );
	}

	// The save dialog is created on demand, so watch for it to appear.
	var pending = false;
	var observer = new MutationObserver( function () {
		if ( pending ) {
			return;
		}
		pending = true;
		requestAnimationFrame( function () {
			pending = false;
			addLink();
		} );
	} );
	observer.observe( document.body, { childList: true, subtree: true } );
}() );
