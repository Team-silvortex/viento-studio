// One batch of errors per visible directory. Equal errors share a details
// row, while the summary counts every affected document.
const LIST_ERROR_SUMMARY_VISIBLE_ENTRIES = 3;
const LIST_ERROR_SUMMARY_AUTO_OPEN_THRESHOLD = 8;
const normalizeDisplayValue = value => String(value ?? '').trim();

export function createListErrors({ document, text: APP_RUNTIME_TEXTS, log: logRuntimeErrorOrMessage,
  describe: getFriendlyRequestError, parseStatusCode, retry }) {
  const LIST_UI_TEXT = APP_RUNTIME_TEXTS.list, LIST_ERROR_SUMMARY_TEXTS = LIST_UI_TEXT.summary;
  function formatListRenderErrorSummary(totalErrorCount, errorCountsByContext, topCount = LIST_ERROR_SUMMARY_VISIBLE_ENTRIES) {
    if (!totalErrorCount) {
      return '';
    }
    const topContexts = [...errorCountsByContext.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topCount)
      .map(([context, count]) => `${context}（${count}）`)
      .join('、');
    return `${LIST_ERROR_SUMMARY_TEXTS.label}：${totalErrorCount}${LIST_ERROR_SUMMARY_TEXTS.unitLabel}${topContexts ? `${LIST_ERROR_SUMMARY_TEXTS.topLabel}${topContexts}` : ''}`;
  }

  function createListErrorSummaryNode(totalErrorCount, errorCountsByContext) {
    if (!totalErrorCount) {
      return null;
    }
    const detailsNode = document.createElement('details');
    const summaryNode = document.createElement('summary');
    const bodyNode = document.createElement('div');
    const listNode = document.createElement('ul');
    const maxVisibleEntries = LIST_ERROR_SUMMARY_VISIBLE_ENTRIES;

    detailsNode.className = 'doc-list-error-summary';
    summaryNode.className = 'doc-list-error-summary-title';
    summaryNode.textContent = `${LIST_ERROR_SUMMARY_TEXTS.label}：${totalErrorCount}${LIST_ERROR_SUMMARY_TEXTS.unitLabel}`;
    bodyNode.className = 'doc-list-error-summary-body';

    const sortedEntries = [...errorCountsByContext.entries()].sort((a, b) => b[1] - a[1]);
    const visibleEntries = sortedEntries.slice(0, maxVisibleEntries);
    const hiddenEntries = sortedEntries.slice(maxVisibleEntries);

    for (const [context, count] of visibleEntries) {
      const listItem = document.createElement('li');
      listItem.textContent = LIST_ERROR_SUMMARY_TEXTS.countTemplate(context, count);
      listNode.appendChild(listItem);
    }

    if (hiddenEntries.length) {
      const moreItem = document.createElement('li');
      const moreNode = document.createElement('details');
      const moreSummary = document.createElement('summary');
      const moreList = document.createElement('ul');

      moreNode.className = 'doc-list-error-summary-more';
      moreSummary.className = 'doc-list-error-summary-more-title';
      moreSummary.textContent = `${LIST_ERROR_SUMMARY_TEXTS.moreLabel} ${hiddenEntries.length} ${LIST_ERROR_SUMMARY_TEXTS.moreSuffix}`;

      for (const [context, count] of hiddenEntries) {
        const listItem = document.createElement('li');
        listItem.textContent = LIST_ERROR_SUMMARY_TEXTS.countTemplate(context, count);
        moreList.appendChild(listItem);
      }

      moreNode.appendChild(moreSummary);
      moreNode.appendChild(moreList);
      moreItem.className = 'doc-list-error-summary-more-item';
      moreItem.appendChild(moreNode);
      listNode.appendChild(moreItem);
    }

    bodyNode.appendChild(listNode);
    detailsNode.appendChild(summaryNode);
    detailsNode.appendChild(bodyNode);
    if (totalErrorCount <= LIST_ERROR_SUMMARY_AUTO_OPEN_THRESHOLD) {
      detailsNode.open = true;
    }
    return detailsNode;
  }

  const renderedErrorOccurrence = new Map();
  const errorCountsByContext = new Map();
  let listRenderErrorCount = 0;

  const countListError = (context) => {
    const contextKey = normalizeDisplayValue(context) || LIST_UI_TEXT.errors.unknownEntry;
    const contextStat = errorCountsByContext.get(contextKey) || 0;
    errorCountsByContext.set(contextKey, contextStat + 1);
    listRenderErrorCount += 1;
  };

  const renderNodeError = (context = LIST_UI_TEXT.errors.nodeDefaultContext, error) => {
    logRuntimeErrorOrMessage(`${APP_RUNTIME_TEXTS.runtimeContext.listNode}：${context}`, error);
    const createRetryButton = () => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'doc-btn-small doc-item-retry-btn';
      button.textContent = LIST_UI_TEXT.actions.retryText;
      button.title = LIST_UI_TEXT.actions.retryListTitle;
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        retry();
      });
      return button;
    };

    const node = document.createElement('div');
    const message = document.createElement('div');
    const retryBtn = createRetryButton();
    const details = document.createElement('details');
    const detailsSummary = document.createElement('summary');
    const detailsBody = document.createElement('pre');
    const detailsText = [];
    const requestErrorText = getFriendlyRequestError(error);
    const statusCode = parseStatusCode(error?.status);
    const statusText = statusCode
      ? statusCode
      : (typeof error?.status === 'string' && error.status.trim() ? normalizeDisplayValue(error?.status) : '');
    const errorFingerprint = `${statusText || ''}||${error?.statusText || ''}||${requestErrorText}`;
    countListError(context);
    const errorOccurrence = renderedErrorOccurrence.get(errorFingerprint);

    if (errorOccurrence) {
      errorOccurrence.count += 1;
      if (errorOccurrence.messageEl) {
        errorOccurrence.messageEl.textContent = `${LIST_UI_TEXT.errors.duplicatePrefix}${errorOccurrence.count}${LIST_UI_TEXT.errors.duplicateSuffix}`;
      }
      return null;
    }


    node.className = 'doc-item doc-item-error';
    message.className = 'doc-item-error-message';
    message.textContent = LIST_UI_TEXT.errors.contextLoadFailureTemplate(context, requestErrorText);

    details.className = 'doc-item-error-details';
    detailsSummary.className = 'doc-item-error-summary';
    detailsSummary.textContent = LIST_UI_TEXT.errors.latestErrorLabel;
    details.appendChild(detailsSummary);

    if (statusText) {
      detailsText.push(`${LIST_UI_TEXT.errors.requestCodeLabel}${statusText}`);
    }
    if (error?.statusText) {
      detailsText.push(`${LIST_UI_TEXT.errors.statusLabel}${error.statusText}`);
    }
    if (error?.message && error.message !== requestErrorText) {
      detailsText.push(`${LIST_UI_TEXT.errors.rawMessageLabel}${error.message}`);
    }
    if (Array.isArray(error?.errors) && error.errors.length > 0) {
      const firstError = error.errors[0];
      if (typeof firstError === 'string' && firstError) {
        detailsText.push(`${LIST_UI_TEXT.errors.detailLabel}${firstError}`);
      } else if (firstError && typeof firstError.message === 'string' && firstError.message) {
        detailsText.push(`${LIST_UI_TEXT.errors.detailLabel}${firstError.message}`);
      }
    } else if (error?.payload?.error) {
      detailsText.push(`${LIST_UI_TEXT.errors.detailLabel}${error.payload.error}`);
    } else if (typeof error?.payload === 'string' && error.payload) {
      detailsText.push(`${LIST_UI_TEXT.errors.detailLabel}${error.payload}`);
    }
    if (!detailsText.length) {
      detailsText.push(`${LIST_UI_TEXT.errors.descriptionLabel}${requestErrorText}`);
    }
    detailsBody.className = 'doc-item-error-body';
    detailsBody.textContent = detailsText.join('\n');
    details.appendChild(detailsBody);

    node.appendChild(message);
    node.appendChild(retryBtn);
    node.appendChild(details);
    renderedErrorOccurrence.set(errorFingerprint, {
      count: 1,
      node,
      messageEl: message,
    });
    return node;
  };

  return {
    append(parent, context, error) {
      const node = renderNodeError(context, error);
      if (node) parent.appendChild(node);
    },
    details: () => createListErrorSummaryNode(listRenderErrorCount, errorCountsByContext),
    summary: () => formatListRenderErrorSummary(listRenderErrorCount, errorCountsByContext),
  };
}
