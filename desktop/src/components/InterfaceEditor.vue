<template>
  <div class="interface-editor">
    <div class="interface-create__section">
      <div class="interface-url-row">
        <div class="interface-url-bar" :class="{ 'interface-url-bar--grpc': isGrpc }">
          <div
            class="interface-url-bar__selects"
            :class="{ 'interface-url-bar__selects--single': isProtocolOnly }"
          >
            <div class="interface-url-bar__protocol-wrap">
              <MenuSelect
                :model-value="protocol"
                class="interface-url-bar__protocol"
                :options="protocolOptions"
                fit-menu
                :menu-width="isProtocolOnly ? 180 : 108"
                @update:model-value="onProtocolChange"
              />
            </div>
            <div v-if="!isProtocolOnly" class="interface-url-bar__method-wrap">
              <MethodPicker
                v-model="method"
                class="interface-url-bar__method"
                :options="methodOptions"
              />
            </div>
          </div>
          <div
            class="interface-url-bar__url-wrap"
            :class="{ 'interface-url-bar__url-wrap--locked': urlLocked }"
          >
            <div ref="urlHighlightRef" class="interface-url-bar__url-highlight">
              <div ref="urlSelLayerRef" class="interface-url-bar__url-sel-layer" />
              <div class="interface-url-bar__url-text" aria-hidden="true" v-html="highlightedUrlHtml" />
            </div>
            <input
              ref="urlInputRef"
              v-model="displayUrl"
              class="interface-url-bar__url native-input"
              :placeholder="isSocket ? '127.0.0.1:9000' : ''"
              spellcheck="false"
              :readonly="urlLocked"
              :tabindex="urlLocked ? -1 : 0"
              @scroll="syncUrlHighlightScroll"
              @paste="onUrlPaste"
              @input="onUrlInput"
              @keydown="onUrlKeydown"
              @mousedown="onUrlMouseDown"
              @mouseup="onUrlMouseUp"
              @select="scheduleUrlCaret"
              @focus="onUrlFocus"
              @blur="onUrlBlur"
              @dblclick="onUrlDblClick"
              @mousemove="onUrlInputMouseMove"
              @mouseleave="onUrlInputMouseLeave"
            />
            <div ref="urlCaretRef" class="interface-url-bar__url-caret" />
            <Teleport to="body">
              <div
                v-if="urlVarTip"
                class="url-var-tip"
                :class="{ 'url-var-tip--missing': urlVarTip.missing }"
                :style="urlVarTipStyle"
                @mouseenter="onUrlVarTipEnter"
                @mouseleave="onUrlVarTipLeave"
              >
                <div class="url-var-tip__key">{{ urlVarTip.key }}</div>
                <div class="url-var-tip__value">{{ urlVarTip.value }}</div>
              </div>
            </Teleport>
          </div>
          <div v-if="isGrpc" class="interface-url-bar__rpc-wrap">
            <MenuSelect
              :model-value="grpcSelectedRpc || null"
              class="interface-url-bar__rpc"
              :options="grpcRpcOptions"
              :placeholder="t('grpc.selectMethod')"
              fit-menu
              :menu-width="280"
              @update:model-value="onGrpcRpcChange"
            />
          </div>
        </div>
        <div class="interface-url-actions">
          <template v-if="isWs">
            <button
              class="btn interface-url-actions__send"
              type="button"
              :class="wsConnected ? 'btn-danger' : 'btn-primary'"
              :disabled="wsConnecting || wsDisconnecting"
              @click="onWsConnectToggle"
            >
              {{
                wsConnecting
                  ? t('request.connecting')
                  : wsDisconnecting
                    ? t('request.disconnecting')
                    : wsConnected
                      ? t('request.disconnect')
                      : t('request.connect')
              }}
            </button>
            <button
              class="btn btn-primary interface-url-actions__send"
              type="button"
              :disabled="!wsConnected || wsSending || !wsCanSend"
              @click="onWsSend"
            >
              {{ wsSending ? t('request.sending') : t('request.send') }}
            </button>
          </template>
          <button
            v-else
            class="btn btn-primary interface-url-actions__send"
            type="button"
            :class="{ 'is-busy': sending, 'is-cancel': sending }"
            @click="sending ? onCancelSend() : onSend()"
          >
            {{
              sending
                ? t('request.cancel')
                : isGrpc
                  ? t('request.invoke')
                  : t('request.send')
            }}
          </button>
          <button
            class="btn interface-url-actions__save"
            type="button"
            :class="{
              'is-busy': saveUi === 'saving',
              'is-saved': saveUi === 'saved',
            }"
            :disabled="saveUi === 'saving'"
            @click="onSave"
          >
            <span class="interface-url-actions__save-label">
              <template v-if="saveUi === 'saved'">
                <span class="interface-url-actions__save-check" aria-hidden="true">✓</span>
                {{ t('common.saved') }}
              </template>
              <template v-else>
                {{ t('common.save') }}
              </template>
            </span>
          </button>
          <button v-if="mode === 'create'" class="btn" type="button" @click="$emit('cancel')">
            {{ t('common.cancel') }}
          </button>
        </div>
      </div>

      <div class="interface-meta-row">
        <MenuSelect
          v-model="folderId"
          class="interface-meta-row__folder"
          :options="folderOptions"
          :placeholder="t('create.selectFolder')"
          fit-content
        />
        <input
          v-model="name"
          class="interface-meta-row__name native-input"
          :placeholder="t('create.apiNamePlaceholder')"
        />
      </div>
    </div>

    <div
      ref="splitContainerRef"
      class="interface-work-split"
      :class="{ 'interface-work-split--grpc': isGrpc }"
    >
      <template v-if="isGrpc">
        <GrpcMethodList
          class="grpc-method-host"
          :style="{ width: `${grpcListWidth}px` }"
          :proto-name="grpcProtoName"
          :services="grpcServices"
          :selected-rpc="grpcSelectedRpc"
          @select="selectGrpcRpc"
          @import="pickProtoFile"
        />
        <div
          class="grpc-list-handle"
          :class="{ 'grpc-list-handle--active': grpcListDragging }"
          @mousedown="startGrpcListDrag"
        />
      </template>
      <div class="interface-work-main">
      <section class="interface-request-pane">
        <div class="interface-request-tabs">
          <button
            v-for="tab in requestTabs"
            :key="tab.id"
            type="button"
            class="interface-request-tabs__tab"
            :class="{ 'interface-request-tabs__tab--active': requestTab === tab.id }"
            @click="requestTab = tab.id"
          >
            {{ t(tab.labelKey) }}
            <span
              v-if="tab.id === 'headers' && headerTabCount"
              class="interface-request-tabs__badge"
            >
              ({{ headerTabCount }})
            </span>
          </button>
        </div>

        <div
          class="interface-request-content"
          :class="{
            'interface-request-content--fill':
              requestTab === 'authorization' || (isGrpc && requestTab === 'message'),
          }"
        >
          <div
            v-if="requestTab === 'params'"
            ref="paramTableEl"
            class="param-table param-table--resizable-wrap"
          >
            <ParamTableColumnResizer
              :columns="paramGridColumns"
              :handles="[false, 'key', 'value', false, false]"
              @resize="startTableColResize"
            />
            <div class="param-table__row param-table__row--head" :style="{ gridTemplateColumns: paramGridColumns }">
              <label class="param-table__check">
                <input
                  type="checkbox"
                  :checked="queryParamsSelectAll.checked"
                  :ref="(el) => setCheckboxIndeterminate(el, queryParamsSelectAll.indeterminate)"
                  :title="t('common.selectAll')"
                  :aria-label="t('common.selectAll')"
                  @change="setAllRowsEnabled(queryParams, ($event.target as HTMLInputElement).checked)"
                />
              </label>
              <span class="param-table__head-cell">{{ t('create.param.name') }}</span>
              <span class="param-table__head-cell">{{ t('common.value') }}</span>
              <span class="param-table__head-cell">{{ t('create.param.desc') }}</span>
              <span class="param-table__head-action" />
            </div>
            <div
              v-for="(row, idx) in queryParams"
              :key="idx"
              class="param-table__row"
              :class="{ 'param-table__row--off': row.enabled === false }"
              :style="{ gridTemplateColumns: paramGridColumns }"
            >
              <label class="param-table__check">
                <input v-model="row.enabled" type="checkbox" />
              </label>
              <input
                v-model="row.name"
                class="param-table__cell"
                :placeholder="t('common.key')"
                @input="onQueryParamChange(idx)"
              />
              <div class="param-table__value">
                <div class="param-table__value-shell">
                  <textarea
                    v-model="row.example"
                    class="param-table__cell param-table__cell--inner param-table__value-input"
                    rows="1"
                    :placeholder="t('common.value')"
                    @mousedown="onExpandableValueMouseDown"
                    @focus="onExpandableValueFocus"
                    @blur="onExpandableValueBlur"
                    @input="onQueryParamValueInput(idx, $event)"
                  />
                </div>
              </div>
              <input
                v-model="row.description"
                class="param-table__cell"
                :placeholder="t('create.param.desc')"
                @input="onQueryParamChange(idx)"
              />
              <button
                type="button"
                class="param-table__del"
                :disabled="queryParams.length <= 1"
                @click="removeQueryRow(idx)"
              >
                ×
              </button>
            </div>
          </div>

          <AuthPane
            v-else-if="requestTab === 'authorization'"
            v-model="authConfig"
            :inherited-config="folderAuthConfig"
          />

          <div
            v-else-if="requestTab === 'headers' || requestTab === 'metadata'"
            class="headers-pane"
          >
            <button
              v-if="requestTab === 'headers' && hiddenHeaders.length"
              type="button"
              class="hidden-headers-toggle"
              :class="{ 'hidden-headers-toggle--open': showHiddenHeaders }"
              :aria-expanded="showHiddenHeaders"
              @click="showHiddenHeaders = !showHiddenHeaders"
            >
              <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                <path
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  d="M1.5 12s3.8-7.5 10.5-7.5S22.5 12 22.5 12 18.7 19.5 12 19.5 1.5 12 1.5 12z"
                />
                <circle
                  cx="12"
                  cy="12"
                  r="3.2"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                />
              </svg>
              {{ t('request.hiddenHeaders', { n: hiddenHeaders.length }) }}
            </button>
            <div ref="paramTableEl" class="param-table param-table--resizable-wrap">
            <ParamTableColumnResizer
              :columns="paramGridColumns"
              :handles="[false, 'key', 'value', false, false]"
              @resize="startTableColResize"
            />
            <div class="param-table__row param-table__row--head" :style="{ gridTemplateColumns: paramGridColumns }">
              <label class="param-table__check">
                <input
                  type="checkbox"
                  :checked="requestHeadersSelectAll.checked"
                  :ref="(el) => setCheckboxIndeterminate(el, requestHeadersSelectAll.indeterminate)"
                  :title="t('common.selectAll')"
                  :aria-label="t('common.selectAll')"
                  @change="setAllRowsEnabled(requestHeaders, ($event.target as HTMLInputElement).checked)"
                />
              </label>
              <span class="param-table__head-cell">{{ t('create.param.name') }}</span>
              <span class="param-table__head-cell">{{ t('common.value') }}</span>
              <span class="param-table__head-cell">{{ t('create.param.desc') }}</span>
              <span class="param-table__head-action" />
            </div>
            <div
              v-for="row in showHiddenHeaders ? hiddenHeaders : []"
              :key="`auto-${row.key}`"
              class="param-table__row param-table__row--auto"
              :class="{ 'param-table__row--off': !autoHeaderEnabled(row.key) }"
              :style="{ gridTemplateColumns: paramGridColumns }"
            >
              <label class="param-table__check">
                <input
                  type="checkbox"
                  :checked="autoHeaderEnabled(row.key)"
                  @change="setAutoHeaderEnabled(row.key, ($event.target as HTMLInputElement).checked)"
                />
              </label>
              <div class="param-table__auto-key">
                <span>{{ row.key }}</span>
                <span
                  class="param-table__auto-info"
                  :title="t('request.hiddenHeaderHint')"
                >i</span>
              </div>
              <div class="param-table__auto-value" :title="row.value">{{ row.value }}</div>
              <div class="param-table__auto-desc" />
              <div class="param-table__auto-spacer" />
            </div>
            <div
              v-for="(row, idx) in requestHeaders"
              :key="idx"
              class="param-table__row"
              :class="{ 'param-table__row--off': row.enabled === false }"
              :style="{ gridTemplateColumns: paramGridColumns }"
            >
              <label class="param-table__check">
                <input v-model="row.enabled" type="checkbox" />
              </label>
              <ComboInput
                v-model="row.name"
                class="param-table__combo"
                :options="HEADER_KEY_SUGGESTIONS"
                :placeholder="t('common.key')"
                @input="onHeaderChange(idx)"
              />
              <div class="param-table__value">
                <div class="param-table__value-shell">
                  <textarea
                    v-model="row.example"
                    class="param-table__cell param-table__cell--inner param-table__value-input"
                    rows="1"
                    :placeholder="t('common.value')"
                    @mousedown="onExpandableValueMouseDown"
                    @focus="onExpandableValueFocus"
                    @blur="onExpandableValueBlur"
                    @input="onHeaderValueInput(idx, $event)"
                  />
                </div>
              </div>
              <input
                v-model="row.description"
                class="param-table__cell"
                :placeholder="t('create.param.desc')"
                @input="onHeaderChange(idx)"
              />
              <button
                type="button"
                class="param-table__del"
                :disabled="requestHeaders.length <= 1"
                @click="removeHeaderRow(idx)"
              >
                ×
              </button>
            </div>
            </div>
          </div>

          <div v-else-if="requestTab === 'body'" class="body-pane">
            <div class="body-format-row">
              <template v-if="isSocket">
                <div class="body-format-switch">
                  <button
                    v-for="mode in ['UTF-8', 'HEX']" :key="mode" type="button"
                    class="body-format-switch__btn"
                    :class="{ 'body-format-switch__btn--active': socketHex === (mode === 'HEX') }"
                    @click="socketHex = mode === 'HEX'"
                  >{{ mode }}</button>
                </div>
                <div class="body-format-switch" :title="t(protocol === 'TCP' ? 'socket.tcp' : 'socket.udp')">
                  <button
                    v-for="wait in [true, false]" :key="String(wait)" type="button"
                    class="body-format-switch__btn"
                    :class="{ 'body-format-switch__btn--active': socketWait === wait }"
                    @click="socketWait = wait"
                  >{{ t(wait ? 'socket.wait' : 'socket.sendOnly') }}</button>
                </div>
              </template>
              <div v-else class="body-format-switch">
                <button
                  v-for="fmt in bodyFormats"
                  :key="fmt.value"
                  type="button"
                  class="body-format-switch__btn"
                  :class="{ 'body-format-switch__btn--active': bodyFormat === fmt.value }"
                  @click="bodyFormat = fmt.value"
                >
                  {{ fmt.label }}
                </button>
              </div>
              <button
                v-if="bodyFormat === 'raw' && !isSocket"
                type="button"
                class="body-format-action"
                @click="formatBodyRaw"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M7 5h10v2H7V5zm0 4h10v2H7V9zm0 4h7v2H7v-2zm-1 6l-4-4h3v-4h2v4h3l-4 4z"
                  />
                </svg>
                {{ t('request.rawFormat') }}
              </button>
              <button
                v-else-if="bodyFormat === 'form-data'"
                type="button"
                class="body-format-action"
                @click="importJsonDialogOpen = true"
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    d="M12 3v10m0 0-4-4m4 4 4-4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"
                  />
                </svg>
                {{ t('request.importJson') }}
              </button>
            </div>

            <p v-if="bodyFormat === 'none'" class="body-none-hint muted">
              {{ t('request.bodyNoneHint') }}
            </p>

            <div
              v-else-if="bodyFormat === 'form-data'"
              ref="paramTableEl"
              class="param-table param-table--resizable-wrap"
            >
              <ParamTableColumnResizer
                :columns="formDataGridColumns"
                :handles="[false, 'key', 'type', 'value', false, false]"
                @resize="startTableColResize"
              />
              <div
                class="param-table__row param-table__row--head"
                :style="{ gridTemplateColumns: formDataGridColumns }"
              >
                <label class="param-table__check">
                  <input
                    type="checkbox"
                    :checked="formDataSelectAll.checked"
                    :ref="(el) => setCheckboxIndeterminate(el, formDataSelectAll.indeterminate)"
                    :title="t('common.selectAll')"
                    :aria-label="t('common.selectAll')"
                    @change="setAllRowsEnabled(formDataFields, ($event.target as HTMLInputElement).checked)"
                  />
                </label>
                <span class="param-table__head-cell">{{ t('create.param.name') }}</span>
                <span class="param-table__head-cell">{{ t('create.param.type') }}</span>
                <span class="param-table__head-cell">{{ t('common.value') }}</span>
                <span class="param-table__head-cell">{{ t('create.param.desc') }}</span>
                <span class="param-table__head-action" />
              </div>
              <div
                v-for="(row, idx) in formDataFields"
                :key="idx"
                class="param-table__row"
                :class="{ 'param-table__row--off': row.enabled === false }"
                :style="{ gridTemplateColumns: formDataGridColumns }"
              >
                <label class="param-table__check">
                  <input v-model="row.enabled" type="checkbox" />
                </label>
                <input
                  v-model="row.name"
                  class="param-table__cell"
                  :placeholder="t('common.key')"
                  @input="onFormDataChange(idx)"
                />
                <div class="param-table__type">
                  <div class="param-table__type-select">
                    <MenuSelect
                      v-model="row.type"
                      compact
                      plain
                      fit-menu
                      dense
                      menu-align="left"
                      :menu-min-width="76"
                      :options="formDataTypeOptions"
                      @update:model-value="onFormDataTypeChange(idx)"
                    />
                  </div>
                </div>
                <div class="param-table__value">
                  <div v-if="row.type !== 'file'" class="param-table__value-shell">
                    <textarea
                      v-model="row.example"
                      class="param-table__cell param-table__cell--inner param-table__value-input"
                      rows="1"
                      :placeholder="t('common.value')"
                      @mousedown="onExpandableValueMouseDown"
                      @focus="onExpandableValueFocus"
                      @blur="onExpandableValueBlur"
                      @input="onFormDataValueInput(idx, $event)"
                    />
                  </div>
                  <label v-else class="param-table__file">
                    <input
                      type="file"
                      class="param-table__file-input"
                      @change="onFormDataFileChange(idx, $event)"
                    />
                    <span class="param-table__file-name" :class="{ filled: !!row.example }">
                      {{ row.example || t('request.formDataSelectFile') }}
                    </span>
                  </label>
                </div>
                <input
                  v-model="row.description"
                  class="param-table__cell"
                  :placeholder="t('create.param.desc')"
                  @input="onFormDataChange(idx)"
                />
                <div class="param-table__actions">
                  <FormDataDictPicker
                    :param-name="row.name"
                    :entries="workspaceDictionaries"
                    :matched="formDataRowDictMatched(row.name)"
                    @before-open="() => refreshWorkspaceDictionaries(true)"
                    @pick="(entry) => applyDictionaryToFormDataRow(idx, entry)"
                    @apply-all="applyDictionaryDescriptionsToAllFormData"
                  />
                  <button
                    type="button"
                    class="param-table__del"
                    :disabled="formDataFields.length <= 1"
                    @click="removeFormDataRow(idx)"
                  >
                    ×
                  </button>
                </div>
              </div>
            </div>

            <RequestBodyRawEditor
              v-else-if="bodyFormat === 'raw'"
              ref="rawBodyEditorRef"
              v-model="bodyRaw"
              :content-type="isSocket ? 'Text' : 'JSON'"
              :placeholder="isSocket ? (socketHex ? '48 65 6C 6C 6F' : t('socket.text')) : t('create.bodyPlaceholder')"
            />
          </div>

          <div v-else-if="requestTab === 'message'" class="body-pane">
            <div class="body-format-row body-format-row--grpc">
              <div class="body-format-switch">
                <button type="button" class="body-format-switch__btn" @click="autoGenerateGrpcMessage">
                  {{ t('grpc.autoGenerate') }}
                </button>
              </div>
              <button type="button" class="body-format-action" @click="formatBodyRaw">
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M7 5h10v2H7V5zm0 4h10v2H7V9zm0 4h7v2H7v-2zm-1 6l-4-4h3v-4h2v4h3l-4 4z"
                  />
                </svg>
                {{ t('request.rawFormat') }}
              </button>
            </div>
            <RequestBodyRawEditor
              ref="rawBodyEditorRef"
              v-model="bodyRaw"
              :placeholder="t('grpc.messagePlaceholder')"
            />
          </div>
        </div>
      </section>

      <div
        class="interface-split-handle"
        :class="{ 'interface-split-handle--active': responseDragging }"
        @mousedown="startResponseDrag"
      />

      <section class="interface-response-pane" :style="{ height: `${responseHeight}px` }">
        <div class="interface-response-bar">
          <div class="interface-response-tabs">
            <button
              type="button"
              class="interface-response-tabs__tab"
              :class="{ 'interface-response-tabs__tab--active': responseTab === 'body' }"
              @click="responseTab = 'body'"
            >
              {{ isWs ? t('response.messages') : isGrpc ? t('request.response') : t('response.body') }}
              <span v-if="isWs && wsMessages.length" class="interface-response-tabs__badge">
                {{ wsMessages.length }}
              </span>
            </button>
            <button
              v-if="!isSocket"
              type="button"
              class="interface-response-tabs__tab"
              :class="{ 'interface-response-tabs__tab--active': responseTab === 'headers' }"
              @click="responseTab = 'headers'"
            >
              {{ isGrpc ? t('request.metadata') : t('response.headers') }}
              <span
                v-if="(isWs ? wsResponseHeaders : response?.headers)?.length"
                class="interface-response-tabs__badge"
              >
                {{ (isWs ? wsResponseHeaders : response?.headers)?.length }}
              </span>
            </button>
          </div>
          <div v-if="isWs" class="interface-response-bar__right">
            <div class="interface-response-meta">
              <span
                class="interface-response-meta__status"
                :class="wsConnected ? 'ok' : wsConnectError ? 'err' : ''"
              >
                {{
                  wsConnected
                    ? t('request.wsConnected')
                    : wsConnectError
                      ? t('request.wsError')
                      : t('request.wsIdle')
                }}
              </span>
              <template v-if="wsStatusText">
                <span class="interface-response-meta__sep" aria-hidden="true" />
                <span class="interface-response-meta__item">{{ wsStatusText }}</span>
              </template>
              <button
                v-if="wsMessages.length"
                type="button"
                class="btn interface-response-clear"
                @click="clearWsMessages"
              >
                {{ t('response.clearMessages') }}
              </button>
            </div>
          </div>
          <div v-else-if="response && !sending" class="interface-response-bar__right">
            <div
              v-if="responseTab === 'body' && !isSendError"
              class="body-format-switch interface-response-type-switch"
            >
              <button
                v-for="fmt in responseBodyTypes"
                :key="fmt.value"
                type="button"
                class="body-format-switch__btn"
                :class="{ 'body-format-switch__btn--active': responseBodyType === fmt.value }"
                @click="responseBodyType = fmt.value"
              >
                {{ fmt.label }}
              </button>
            </div>
            <div class="interface-response-meta">
              <span class="interface-response-meta__status" :class="responseStatusClass">
                {{ response.status ? `${response.status} ${response.status_text}` : response.status_text }}
              </span>
              <span class="interface-response-meta__sep" aria-hidden="true" />
              <span class="interface-response-meta__item">{{ response.duration_ms }} ms</span>
              <span class="interface-response-meta__sep" aria-hidden="true" />
              <span class="interface-response-meta__item">{{ responseBodySize }}</span>
            </div>
          </div>
        </div>

        <div class="interface-response-content">
          <template v-if="isWs">
            <div v-if="responseTab === 'body'" class="ws-message-list" ref="wsMessageListRef">
              <p v-if="!wsMessages.length" class="interface-response-empty muted">
                {{ t('response.wsEmpty') }}
              </p>
              <div
                v-for="msg in wsMessages"
                :key="msg.id"
                class="ws-message"
                :class="`ws-message--${msg.direction}`"
              >
                <div class="ws-message__meta">
                  <span class="ws-message__dir">{{ wsDirectionLabel(msg.direction) }}</span>
                  <span class="ws-message__type">{{ msg.messageType }}</span>
                  <span class="ws-message__time">{{ formatWsTime(msg.at) }}</span>
                </div>
                <pre class="ws-message__body">{{ msg.data }}</pre>
              </div>
            </div>
            <div v-else class="interface-response-headers-table">
              <div class="interface-response-headers-table__head">
                <span>{{ t('common.key') }}</span>
                <span>{{ t('common.value') }}</span>
              </div>
              <div
                v-for="(h, i) in wsResponseHeaders"
                :key="`${h.key}-${i}`"
                class="interface-response-headers-table__row"
              >
                <span class="interface-response-headers-table__key">{{ h.key }}</span>
                <span class="interface-response-headers-table__value">{{ h.value }}</span>
              </div>
              <p v-if="!wsResponseHeaders.length" class="interface-response-empty muted">
                {{ t('response.empty') }}
              </p>
            </div>
          </template>
          <div v-else-if="sending" class="interface-response-loading" role="status" aria-live="polite">
            <div class="interface-response-loading__spinner" aria-hidden="true" />
            <p class="interface-response-loading__text">{{ t('request.sending') }}</p>
          </div>
          <ResponseErrorState v-else-if="isSendError" :message="response?.body ?? ''" />
          <template v-else-if="response">
            <RequestBodyRawEditor
              v-if="responseTab === 'body'"
              ref="responseBodyEditorRef"
              :model-value="responseDisplayBody"
              :content-type="responseBodyType"
              readonly
              class="interface-response-raw"
              @scroll="onResponseBodyScroll"
            />
            <div v-else class="interface-response-headers-table">
              <div class="interface-response-headers-table__head">
                <span>{{ t('common.key') }}</span>
                <span>{{ t('common.value') }}</span>
              </div>
              <div
                v-for="(h, i) in response.headers"
                :key="`${h.key}-${i}`"
                class="interface-response-headers-table__row"
              >
                <span class="interface-response-headers-table__key">{{ h.key }}</span>
                <span class="interface-response-headers-table__value">{{ h.value }}</span>
              </div>
            </div>
          </template>
          <p v-else class="interface-response-empty muted">{{ t('response.empty') }}</p>
        </div>
      </section>
      </div>
    </div>
    <input
      ref="protoFileRef"
      type="file"
      accept=".proto,text/plain"
      class="grpc-file-input"
      @change="onProtoFileChange"
    />
    <ConfirmDialog
      v-model:open="validationDialogOpen"
      :title="validationDialogTitle"
      :message="validationDialogMessage"
      variant="primary"
      :show-cancel="false"
      @confirm="validationDialogOpen = false"
    />
    <ImportJsonDialog v-model:open="importJsonDialogOpen" @apply="onImportFormDataJson" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { useI18n } from '../i18n'
import { useContainerBoundedResize } from '../composables/useDragResize'
import { useColumnResize } from '../composables/useColumnResize'
import {
  appendWsTabMessage,
  clearWsMessages as clearWsTabMessages,
  disconnectWsTab,
  disposeAllWsTabs,
  ensureWsEventListener,
  ensureWsTabSession,
  type WsMessageItem,
} from '../composables/wsSessionRegistry'
import type { ParamRow } from './ParamTable.vue'
import MenuSelect from './MenuSelect.vue'
import AuthPane from './AuthPane.vue'
import MethodPicker from './MethodPicker.vue'
import ComboInput from './ComboInput.vue'
import ParamTableColumnResizer from './ParamTableColumnResizer.vue'
import RequestBodyRawEditor from './RequestBodyRawEditor.vue'
import ResponseErrorState from './ResponseErrorState.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import ImportJsonDialog from './ImportJsonDialog.vue'
import FormDataDictPicker from './FormDataDictPicker.vue'
import GrpcMethodList from './GrpcMethodList.vue'
import { formatJsonLenient, stripJsonComments } from '../utils/raw-json-utils'
import { applyFormDataJsonImport, type FormDataImportMode } from '../utils/form-data-json-import'
import {
  applyDictDescriptionsToFormData,
  paramHasDictMatch,
} from '../utils/dictionary-match'
import { looksLikeCurl, parseCurl, type ParsedCurl } from '../utils/parse-curl'
import { buildAutoHeaders, isAutoHeaderEnabled, sendableAutoHeaders } from '../utils/auto-headers'
import { HEADER_KEY_SUGGESTIONS } from '../utils/header-keys'
import {
  appendQueryToUrl,
  applyAuth,
  authConfigFromPersisted,
  authConfigToPersisted,
  emptyAuthConfig,
  previewAuthSync,
  resolveEffectiveAuthConfig,
  substituteAuthConfig,
  type AuthConfig,
} from '../utils/auth'
import { applyEnvVars, findEnvVarSpans } from '../utils/env-vars'
import {
  compactGrpcMetadata,
  fillGrpcMessageSamples,
  findGrpcMethod,
  firstRpcPath,
  normalizeGrpcMetadata,
  parseGrpcCatalog,
  type GrpcCatalog,
  type GrpcService,
} from '../utils/grpc'
import {
  isKnownProtocol,
  isProtocolOnlySelect,
  methodsForProtocol,
  normalizeProtocol,
  protocolFamily,
  protocolLabel,
  switchableProtocols,
  type Protocol,
} from '../utils/http-method'
import { useToast } from '../composables/useToast'
import { useWorkspaceContext } from '../composables/useWorkspaceContext'
import { createTextUndo, matchUndoRedoKey } from '../composables/useTextUndo'
import type { DictionaryEntryRow, FormDataSendField, HeaderPair, SendResponse } from '../types'

export type FolderOption = { id: number; name: string; parent_id: number; label: string }

type QueryParamRow = ParamRow & { enabled: boolean }

type WsConnectResult = {
  session_id: string
  status: number
  status_text: string
  headers: HeaderPair[]
  url: string
}
type HeaderRow = ParamRow & { enabled: boolean }
type BodyFormat = 'none' | 'form-data' | 'raw'
type FormDataRow = ParamRow & { enabled: boolean; fileData?: string; fileName?: string }
type RequestTabId = 'params' | 'authorization' | 'headers' | 'body' | 'message' | 'metadata'

const props = defineProps<{
  mode: 'create' | 'edit'
  workspaceId: number
  projectId: number
  tabId: string
  interfaceId?: number | null
  initial?: {
    name?: string
    method?: string
    url?: string
    folder_id?: number
    status?: number
    detail?: Record<string, unknown> | null
    lastResponse?: SendResponse | null
    requestPaneTab?: RequestTabId
    responseScrollTop?: number
  } | null
}>()

const emit = defineEmits<{
  saved: [id: number]
  cancel: []
  'state-change': []
  'editor-ready': []
}>()

const { t } = useI18n()
const { showToast } = useToast()
const { environmentId, envVarsRevision } = useWorkspaceContext()
const folderOptions = computed(() => [
  { value: 0, label: t('create.noFolder') },
  ...folders.value.map((f) => ({ value: f.id, label: f.label })),
])
const envVarKeys = ref<Set<string>>(new Set())
const envVarMap = ref<Record<string, string>>({})
const urlHighlightRef = ref<HTMLElement | null>(null)
const urlSelLayerRef = ref<HTMLElement | null>(null)
const urlCaretRef = ref<HTMLElement | null>(null)
let urlSelectAnchor: number | null = null
let urlWidthCache: { text: string; font: string; widths: number[] } | null = null
const urlInputRef = ref<HTMLInputElement | null>(null)
const urlUndo = createTextUndo()
let applyingUrlUndo = false

type UrlVarTip = {
  key: string
  value: string
  missing: boolean
  left: number
  top: number
}
const urlVarTip = ref<UrlVarTip | null>(null)
const urlVarTipStyle = computed(() => {
  const tip = urlVarTip.value
  if (!tip) return {}
  return {
    left: `${tip.left}px`,
    top: `${tip.top}px`,
  }
})
let urlVarTipHideTimer: ReturnType<typeof setTimeout> | null = null
let urlVarTipShowTimer: ReturnType<typeof setTimeout> | null = null
const URL_VAR_TIP_SHOW_DELAY_MS = 420
const URL_VAR_TIP_HIDE_DELAY_MS = 200

type UrlVarRange = { start: number; end: number; key: string; ok: boolean }

type UrlVarHitBox = UrlVarRange & { left: number; right: number; bottom: number }

let urlInputMeasureCtx: CanvasRenderingContext2D | null = null
let urlInputMeasureFont = ''
let urlVarHitBoxes: UrlVarHitBox[] = []
let urlVarHitBoxesFor = ''
let urlVarHoverRaf = 0
let urlVarHoverKey: string | null = null
let urlVarTipPinned = false

function findUrlVarRanges(text: string): UrlVarRange[] {
  return findEnvVarSpans(text).map((span) => ({
    start: span.start,
    end: span.end,
    key: span.key,
    ok: envVarKeys.value.has(span.key),
  }))
}

function urlInputTextCtx(input: HTMLInputElement): CanvasRenderingContext2D {
  if (!urlInputMeasureCtx) {
    const canvas = document.createElement('canvas')
    urlInputMeasureCtx = canvas.getContext('2d')!
  }
  const style = getComputedStyle(input)
  const font = `${style.fontStyle} ${style.fontVariant} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  if (font !== urlInputMeasureFont) {
    urlInputMeasureCtx.font = font
    urlInputMeasureFont = font
  }
  return urlInputMeasureCtx
}

function urlInputTextWidth(input: HTMLInputElement, text: string): number {
  return urlInputTextCtx(input).measureText(text).width
}

let urlBarMetrics: { gap: number; outset: number; pad: number } | null = null

function readUrlBarMetrics(refresh = false) {
  const el = urlHighlightRef.value
  if (!refresh && urlBarMetrics) return urlBarMetrics
  if (!el) return { gap: 6, outset: 3, pad: 10 }
  const style = getComputedStyle(el)
  const gap = parseFloat(style.getPropertyValue('--url-var-gap'))
  const outset = parseFloat(style.getPropertyValue('--url-var-outset'))
  const pad = parseFloat(style.paddingLeft)
  urlBarMetrics = {
    gap: Number.isFinite(gap) ? gap : 6,
    outset: Number.isFinite(outset) ? outset : 3,
    pad: Number.isFinite(pad) ? pad : 0,
  }
  return urlBarMetrics
}

/** Same gap as `.url-var { margin }` — space outside the frame, not inside it. */
function urlVarGapPx(): number {
  return readUrlBarMetrics().gap
}

/** How far the chip frame sits outside the glyphs. Matches `--url-var-outset`. */
function urlVarOutsetPx(): number {
  return readUrlBarMetrics().outset
}

function urlPrefixWidths(input: HTMLInputElement, text: string): number[] {
  const font = urlInputMeasureFont
  if (
    urlWidthCache &&
    urlWidthCache.text === text &&
    urlWidthCache.font === font &&
    urlWidthCache.widths.length === text.length + 1
  ) {
    return urlWidthCache.widths
  }
  const ctx = urlInputTextCtx(input)
  const widths = new Array<number>(text.length + 1)
  widths[0] = 0
  for (let i = 1; i <= text.length; i += 1) {
    widths[i] = ctx.measureText(text.slice(0, i)).width
  }
  urlWidthCache = { text, font: urlInputMeasureFont, widths }
  return widths
}

/** Left edge of the glyph at `index`, after the gap outside each {{var}} block. */
function urlHighlightX(input: HTMLInputElement, text: string, index: number, gap: number): number {
  let x = urlPrefixWidths(input, text)[index] ?? 0
  for (const range of findUrlVarRanges(text)) {
    if (index >= range.start) x += gap
    if (index >= range.end) x += gap
  }
  return x
}

/**
 * One highlight for a continuous range. The margin beside {{URL}} stays inside
 * the bar when the selection crosses it, so the path is not left in a hole.
 * A selection that starts or ends on the chip stops inside the frame border.
 */
function urlSelectionBoxes(
  input: HTMLInputElement,
  text: string,
  start: number,
  end: number,
  gap: number,
  pad: number,
): { left: number; width: number }[] {
  if (end <= start) return []
  const outset = urlVarOutsetPx()
  const border = 1
  let left = pad + urlHighlightX(input, text, start, gap)
  let right = pad + urlHighlightX(input, text, end, gap)
  for (const range of findUrlVarRanges(text)) {
    if (start === range.start) left -= outset - border
    if (end === range.end) right += outset - border - gap
    else if (end === range.start) right -= gap
  }
  if (right <= left) return []
  return [{ left, width: right - left }]
}

/** Caret index under the pointer, using the spaced highlight rather than the raw string. */
function urlCaretIndexAt(input: HTMLInputElement, clientX: number): number {
  const text = input.value
  if (!text) return 0
  const style = getComputedStyle(input)
  const padL = parseFloat(style.paddingLeft) || 0
  const x = clientX - input.getBoundingClientRect().left - padL + input.scrollLeft
  if (x <= 0) return 0
  const gap = urlVarGapPx()
  urlPrefixWidths(input, text)
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (urlHighlightX(input, text, mid, gap) < x) lo = mid + 1
    else hi = mid
  }
  if (lo > 0) {
    const prev = urlHighlightX(input, text, lo - 1, gap)
    const here = urlHighlightX(input, text, lo, gap)
    if (x - prev < here - x) return lo - 1
  }
  return lo
}

let urlCaretBlinkName = 'url-caret-blink'

function paintUrlCaret(left: number, visible: boolean) {
  const caret = urlCaretRef.value
  if (!caret) return
  if (!visible) {
    caret.style.display = 'none'
    return
  }
  const next = `${left}px`
  const moved = caret.style.display !== 'block' || caret.style.left !== next
  caret.style.display = 'block'
  caret.style.left = next
  // Restart the blink on each move so the bar stays solid while it travels.
  if (moved) {
    urlCaretBlinkName = urlCaretBlinkName === 'url-caret-blink' ? 'url-caret-blink-2' : 'url-caret-blink'
    caret.style.animationName = urlCaretBlinkName
  }
}

function paintUrlSelection(boxes: { left: number; width: number }[]) {
  const layer = urlSelLayerRef.value
  if (!layer) return
  while (layer.childElementCount > boxes.length) layer.lastElementChild?.remove()
  while (layer.childElementCount < boxes.length) {
    const block = document.createElement('div')
    block.className = 'interface-url-bar__url-sel'
    layer.appendChild(block)
  }
  for (let i = 0; i < boxes.length; i += 1) {
    const el = layer.children[i] as HTMLElement
    el.style.left = `${boxes[i].left}px`
    el.style.width = `${boxes[i].width}px`
  }
}

let urlCaretFrame = 0

/** Arrow-key repeat moves the caret many times before keyup. Paint on the next frame. */
function scheduleUrlCaret() {
  if (urlCaretFrame) return
  urlCaretFrame = requestAnimationFrame(() => {
    urlCaretFrame = 0
    syncUrlCaret()
  })
}

function onUrlSelectionChange() {
  const input = urlInputRef.value
  if (!input || document.activeElement !== input) return
  scheduleUrlCaret()
}

function onUrlFocus() {
  readUrlBarMetrics(true)
  syncUrlCaret()
}

function onUrlBlur() {
  const input = urlInputRef.value
  if (input && input.selectionStart !== input.selectionEnd) {
    const caret = input.selectionEnd ?? input.selectionStart ?? 0
    input.setSelectionRange(caret, caret)
  }
  syncUrlCaret()
}

function syncUrlCaret() {
  const input = urlInputRef.value
  const highlight = urlHighlightRef.value
  if (!input || !highlight) {
    paintUrlCaret(0, false)
    paintUrlSelection([])
    return
  }
  const text = input.value
  const { gap, pad: padL } = readUrlBarMetrics()
  const start = input.selectionStart ?? 0
  const end = input.selectionEnd ?? start
  const focused = document.activeElement === input
  if (focused && start !== end) {
    paintUrlCaret(0, false)
    paintUrlSelection(urlSelectionBoxes(input, text, start, end, gap, padL))
    return
  }
  paintUrlSelection([])
  paintUrlCaret(padL + urlHighlightX(input, text, start, gap), focused)
}

function stopUrlDragListeners() {
  window.removeEventListener('mousemove', onUrlWindowDragMove)
  window.removeEventListener('mouseup', onUrlWindowDragEnd)
}

function onUrlWindowDragMove(event: MouseEvent) {
  const el = urlInputRef.value
  if (!el || urlSelectAnchor == null) return
  if (event.buttons !== 1) {
    onUrlWindowDragEnd(event)
    return
  }
  const index = urlCaretIndexAt(el, event.clientX)
  const start = Math.min(urlSelectAnchor, index)
  const end = Math.max(urlSelectAnchor, index)
  if (el.selectionStart !== start || el.selectionEnd !== end) {
    el.setSelectionRange(start, end)
  }
}

function onUrlWindowDragEnd(event: MouseEvent) {
  stopUrlDragListeners()
  const el = urlInputRef.value
  const anchor = urlSelectAnchor
  urlSelectAnchor = null
  if (!el || anchor == null || event.button !== 0) {
    syncUrlCaret()
    return
  }
  const index = urlCaretIndexAt(el, event.clientX)
  el.setSelectionRange(Math.min(anchor, index), Math.max(anchor, index))
  syncUrlCaret()
}

function onUrlMouseDown(event: MouseEvent) {
  const el = urlInputRef.value
  if (!el || event.button !== 0 || event.detail > 1) return
  el.focus()
  urlSelectAnchor = urlCaretIndexAt(el, event.clientX)
  el.setSelectionRange(urlSelectAnchor, urlSelectAnchor)
  // Own the drag, including moves that leave the field, so a fast drag still
  // reaches the characters under the pointer.
  stopUrlDragListeners()
  window.addEventListener('mousemove', onUrlWindowDragMove)
  window.addEventListener('mouseup', onUrlWindowDragEnd)
  event.preventDefault()
}

function onUrlMouseUp(event: MouseEvent) {
  if (event.detail > 1) {
    stopUrlDragListeners()
    urlSelectAnchor = null
    syncUrlCaret()
  }
}

/**
 * `{{URL}}` is one block. Double-click selects that variable, or the path beside it,
 * and never both as a single string.
 */
function selectUrlRange(el: HTMLInputElement, start: number, end: number) {
  const apply = () => {
    try {
      el.setSelectionRange(start, end)
    } catch {
      /* ignore */
    }
  }
  apply()
  // Word-selection can land after dblclick; apply again so {{URL}} stays one block.
  requestAnimationFrame(apply)
}

function onUrlDblClick(event: MouseEvent) {
  const el = urlInputRef.value
  if (!el) return
  const text = el.value
  const index = urlCaretIndexAt(el, event.clientX)
  const ranges = findUrlVarRanges(text)
  const hit = ranges.find((range) => index >= range.start && index < range.end)
  if (hit) {
    selectUrlRange(el, hit.start, hit.end)
    return
  }

  let start = el.selectionStart ?? index
  let end = el.selectionEnd ?? index
  if (start === end) {
    start = index
    end = Math.min(text.length, index + 1)
  }
  for (const range of ranges) {
    if (end <= range.start || start >= range.end) continue
    if (index >= range.end) start = Math.max(start, range.end)
    else end = Math.min(end, range.start)
  }
  start = Math.max(0, Math.min(start, text.length))
  end = Math.max(start, Math.min(end, text.length))
  if (end > start) selectUrlRange(el, start, end)
}

function rebuildUrlVarHitBoxes() {
  const input = urlInputRef.value
  const text = displayUrl.value
  urlVarHitBoxesFor = text
  if (!input || !text) {
    urlVarHitBoxes = []
    return
  }
  const rect = input.getBoundingClientRect()
  const padL = parseFloat(getComputedStyle(input).paddingLeft) || 0
  const bottom = rect.bottom + 6
  const scrollLeft = input.scrollLeft
  const gap = urlVarGapPx()
  let shift = 0
  urlVarHitBoxes = findUrlVarRanges(text).map((r) => {
    const left = rect.left + padL + urlInputTextWidth(input, text.slice(0, r.start)) + shift + gap - scrollLeft
    shift += gap
    const right = rect.left + padL + urlInputTextWidth(input, text.slice(0, r.end)) + shift - scrollLeft
    shift += gap
    return { ...r, left, right, bottom }
  })
}

function clearUrlVarTipHideTimer() {
  if (urlVarTipHideTimer == null) return
  clearTimeout(urlVarTipHideTimer)
  urlVarTipHideTimer = null
}

function clearUrlVarTipShowTimer() {
  if (urlVarTipShowTimer == null) return
  clearTimeout(urlVarTipShowTimer)
  urlVarTipShowTimer = null
}

function hideUrlVarTip() {
  clearUrlVarTipHideTimer()
  clearUrlVarTipShowTimer()
  if (urlVarHoverRaf) {
    cancelAnimationFrame(urlVarHoverRaf)
    urlVarHoverRaf = 0
  }
  urlVarTipPinned = false
  urlVarTip.value = null
  urlVarHoverKey = null
}

function scheduleHideUrlVarTip() {
  if (urlVarTipPinned) return
  clearUrlVarTipShowTimer()
  if (!urlVarTip.value) return
  clearUrlVarTipHideTimer()
  urlVarTipHideTimer = setTimeout(() => {
    urlVarTipHideTimer = null
    if (urlVarTipPinned) return
    urlVarTip.value = null
    urlVarHoverKey = null
  }, URL_VAR_TIP_HIDE_DELAY_MS)
}

function openUrlVarTip(hit: UrlVarHitBox) {
  clearUrlVarTipHideTimer()
  const rawValue = envVarMap.value[hit.key]
  let value: string
  if (!hit.ok) value = t('request.envVarUndefined')
  else if (rawValue == null || rawValue === '') value = t('request.envVarEmpty')
  else value = rawValue
  urlVarTip.value = {
    key: hit.key,
    value,
    missing: !hit.ok,
    left: (hit.left + hit.right) / 2,
    top: hit.bottom,
  }
}

function scheduleShowUrlVarTip(hit: UrlVarHitBox) {
  clearUrlVarTipHideTimer()
  // Already showing this key — keep it.
  if (urlVarTip.value?.key === hit.key) return
  clearUrlVarTipShowTimer()
  urlVarTipShowTimer = setTimeout(() => {
    urlVarTipShowTimer = null
    openUrlVarTip(hit)
  }, URL_VAR_TIP_SHOW_DELAY_MS)
}

function onUrlVarTipEnter() {
  urlVarTipPinned = true
  clearUrlVarTipHideTimer()
  clearUrlVarTipShowTimer()
}

function onUrlVarTipLeave() {
  urlVarTipPinned = false
  scheduleHideUrlVarTip()
}

function onUrlInputMouseMove(event: MouseEvent) {
  // Dragging to select text — skip heavy work (was freezing the UI).
    if (event.buttons !== 0) {
      if (urlVarHoverKey !== null || urlVarTip.value || urlVarTipShowTimer != null) {
        hideUrlVarTip()
      }
      return
    }

  const clientX = event.clientX
  if (urlVarHoverRaf) cancelAnimationFrame(urlVarHoverRaf)
  urlVarHoverRaf = requestAnimationFrame(() => {
    urlVarHoverRaf = 0
    const input = urlInputRef.value
    if (!input) return

    const text = displayUrl.value
    if (urlVarHitBoxesFor !== text) rebuildUrlVarHitBoxes()

    const hit = urlVarHitBoxes.find((r) => clientX >= r.left && clientX < r.right)
    if (!hit) {
      if (urlVarHoverKey !== null || urlVarTipShowTimer != null) {
        urlVarHoverKey = null
        clearUrlVarTipShowTimer()
        scheduleHideUrlVarTip()
      }
      return
    }

    if (urlVarHoverKey === hit.key) {
      // Still over same var — cancel pending hide if any.
      clearUrlVarTipHideTimer()
      return
    }
    urlVarHoverKey = hit.key
    scheduleShowUrlVarTip(hit)
  })
}

function onUrlInputMouseLeave() {
  urlVarHoverKey = null
  clearUrlVarTipShowTimer()
  // Delay hide so pointer can move onto the tip bubble.
  scheduleHideUrlVarTip()
}

function urlSnapshot() {
  const el = urlInputRef.value
  const text = displayUrl.value
  return {
    text,
    start: el?.selectionStart ?? text.length,
    end: el?.selectionEnd ?? text.length,
  }
}

function resetUrlUndo() {
  void nextTick(() => {
    urlUndo.reset(urlSnapshot())
  })
}

function onUrlInput() {
  if (urlLocked.value || applyingUrlUndo) return
  void nextTick(() => urlUndo.noteInput(urlSnapshot()))
}

function onUrlKeydown(event: KeyboardEvent) {
  if (urlLocked.value) {
    // Allow selection shortcuts; block edits / undo that would change the URL.
    if (event.key.length === 1 || event.key === 'Backspace' || event.key === 'Delete') {
      event.preventDefault()
    }
    if (matchUndoRedoKey(event)) event.preventDefault()
    return
  }
  const kind = matchUndoRedoKey(event)
  if (!kind) return
  event.preventDefault()
  const snap =
    kind === 'undo' ? urlUndo.undo(urlSnapshot()) : urlUndo.redo(urlSnapshot())
  if (!snap) return
  applyingUrlUndo = true
  parseUrlInput(snap.text)
  void nextTick(() => {
    const el = urlInputRef.value
    if (el) {
      const start = Math.max(0, Math.min(snap.start, el.value.length))
      const end = Math.max(0, Math.min(snap.end, el.value.length))
      try {
        el.setSelectionRange(start, end)
      } catch {
        /* ignore */
      }
    }
    applyingUrlUndo = false
  })
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function syncUrlHighlightScroll(e: Event) {
  const el = e.target as HTMLInputElement
  if (urlHighlightRef.value) {
    urlHighlightRef.value.scrollLeft = el.scrollLeft
  }
  hideUrlVarTip()
  urlVarHoverKey = null
  urlVarHitBoxesFor = ''
  syncUrlCaret()
}

async function refreshEnvVars() {
  if (!environmentId.value) {
    envVarKeys.value = new Set()
    envVarMap.value = {}
    return
  }
  try {
    const rows = await invoke<[string, string][]>('get_env_vars', {
      environmentId: environmentId.value,
    })
    const map: Record<string, string> = {}
    const keys = new Set<string>()
    for (const [k, v] of rows) {
      keys.add(k)
      map[k] = v
    }
    envVarKeys.value = keys
    envVarMap.value = map
  } catch {
    envVarKeys.value = new Set()
    envVarMap.value = {}
  }
}

watch([environmentId, envVarsRevision], () => {
  void refreshEnvVars()
})

function requestTabForProtocol(tab: RequestTabId | undefined, proto: Protocol): RequestTabId {
  const family = protocolFamily(proto)
  if (family === 'tcp') return 'body'
  const current = tab ?? (family === 'grpc' ? 'message' : 'body')
  if (family === 'grpc') {
    if (current === 'headers' || current === 'metadata') return 'metadata'
    return 'message'
  }
  if (current === 'message') return 'body'
  if (current === 'metadata') return 'headers'
  if (family === 'ws' && current === 'authorization') return 'body'
  return current
}

const allRequestTabs: { id: RequestTabId; labelKey: string }[] = [
  { id: 'params', labelKey: 'request.params' },
  { id: 'authorization', labelKey: 'request.authorization' },
  { id: 'headers', labelKey: 'request.headers' },
  { id: 'body', labelKey: 'request.body' },
]

const grpcRequestTabs: { id: RequestTabId; labelKey: string }[] = [
  { id: 'message', labelKey: 'request.message' },
  { id: 'metadata', labelKey: 'request.metadata' },
]

const isGrpc = computed(() => protocolFamily(protocol.value) === 'grpc')
const isWs = computed(() => protocolFamily(protocol.value) === 'ws')
const isSocket = computed(() => protocolFamily(protocol.value) === 'tcp')
const socketHex = ref(false)
const socketWait = ref(true)

const requestTabs = computed(() => {
  if (isSocket.value) return allRequestTabs.filter((tab) => tab.id === 'body')
  if (isGrpc.value) return grpcRequestTabs
  if (isWs.value) {
    return allRequestTabs.filter((tab) => tab.id !== 'authorization')
  }
  return allRequestTabs
})

const bodyFormats = computed(() => {
  if (isWs.value) {
    return [
      { value: 'none' as const, label: t('request.bodyNone') },
      { value: 'raw' as const, label: t('request.bodyRaw') },
    ]
  }
  return [
    { value: 'none' as const, label: t('request.bodyNone') },
    { value: 'form-data' as const, label: t('request.bodyFormData') },
    { value: 'raw' as const, label: t('request.bodyRaw') },
  ]
})

const formDataTypeOptions = computed(() => [
  { value: 'string', label: '[string]' },
  { value: 'file', label: '[file]' },
])

const splitContainerRef = ref<HTMLElement | null>(null)
const {
  size: responseHeight,
  dragging: responseDragging,
  startDrag: startResponseDrag,
  clampToContainer: clampResponseHeight,
  reloadFromStorage: reloadResponseHeight,
} = useContainerBoundedResize(splitContainerRef, {
  axis: 'y',
  min: 120,
  initial: 280,
  maxRatio: 0.75,
  // Per-interface height; legacy global key used only as first-time fallback.
  storageKey: () =>
    props.interfaceId != null
      ? `interface_response_height:${props.interfaceId}`
      : 'interface_response_height:create',
  fallbackStorageKey: 'interface_response_height',
})
const {
  size: grpcListWidth,
  dragging: grpcListDragging,
  startDrag: startGrpcListDrag,
} = useContainerBoundedResize(splitContainerRef, {
  axis: 'x',
  min: 180,
  initial: 240,
  maxRatio: 0.42,
  storageKey: 'grpc_method_list_width',
})

watch(
  () => props.interfaceId,
  () => {
    reloadResponseHeight()
  },
)

const folders = ref<FolderOption[]>([])
const saveUi = ref<'idle' | 'saving' | 'saved'>('idle')
const sending = ref(false)
const activeRequestId = ref<string | null>(null)
/** Bumped on Cancel so a late gRPC/HTTP result is ignored. */
let sendGeneration = 0

function newRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function isRequestCancelled(e: unknown): boolean {
  const msg = invokeErrorMessage(e).toLowerCase()
  return msg.includes('request cancelled') || msg.includes('canceled')
}

async function onCancelSend(notify = true) {
  if (!sending.value) return
  sendGeneration += 1
  const id = activeRequestId.value
  activeRequestId.value = null
  sending.value = false
  if (notify) emit('state-change')
  if (id) {
    try {
      await invoke('cancel_http_request', { requestId: id })
    } catch {
      // Request may have already finished.
    }
  }
}
const wsSession = computed(() => ensureWsTabSession(props.tabId))
const wsConnected = computed(() => wsSession.value.connected)
const wsConnecting = computed(() => wsSession.value.connecting)
const wsDisconnecting = computed(() => wsSession.value.disconnecting)
/** WS connected / connecting / disconnecting: URL must not change mid-session. */
const urlLocked = computed(
  () => isWs.value && (wsConnected.value || wsConnecting.value || wsDisconnecting.value),
)
const wsSending = computed({
  get: () => wsSession.value.sending,
  set: (v: boolean) => {
    wsSession.value.sending = v
  },
})
const wsSessionId = computed(() => wsSession.value.sessionId)
/** Newest first for the Message panel. */
const wsMessages = computed(() => {
  const list = wsSession.value.messages
  if (list.length <= 1) return list
  return list.slice().reverse()
})
const wsResponseHeaders = computed({
  get: () => wsSession.value.responseHeaders,
  set: (v: HeaderPair[]) => {
    wsSession.value.responseHeaders = v
  },
})
const wsStatusText = computed({
  get: () => wsSession.value.statusText,
  set: (v: string) => {
    wsSession.value.statusText = v
  },
})
const wsConnectError = computed({
  get: () => wsSession.value.connectError,
  set: (v: boolean) => {
    wsSession.value.connectError = v
  },
})
const wsMessageListRef = ref<HTMLElement | null>(null)
let saveUiTimer: ReturnType<typeof setTimeout> | null = null
const protocol = ref<Protocol>('HTTP')
const method = ref('POST')
const isCreateMode = computed(() => props.mode === 'create')
const isProtocolOnly = computed(() => isProtocolOnlySelect(protocol.value))
const protocolOptions = computed(() =>
  switchableProtocols(protocol.value, isCreateMode.value).map((p) => ({
    value: p,
    label: protocolLabel(p),
  })),
)
const methodOptions = computed(() => methodsForProtocol(protocol.value))

function onProtocolChange(value: string | number | null) {
  // Keep protocol fixed while WS session is active (URL is locked the same way).
  if (urlLocked.value) return
  const next = normalizeProtocol(value)
  if (next === protocol.value) return
  if (!isCreateMode.value) {
    const allowed = switchableProtocols(protocol.value, false)
    if (!allowed.includes(next)) return
  }
  const prevFamily = protocolFamily(protocol.value)
  protocol.value = next
  if (protocolFamily(next) === 'tcp' && /^(tcp|udp):\/\//i.test(displayUrl.value)) {
    displayUrl.value = displayUrl.value.replace(/^(tcp|udp):/i, next.toLowerCase() + ':')
  }
  // Only user-driven protocol changes disconnect; tab switches must keep the socket.
  if (prevFamily === 'ws' && protocolFamily(next) !== 'ws') {
    void disconnectWsSession(true)
  }
}

// Keep method valid when protocol changes (picker or URL scheme).
watch(protocol, (next) => {
  const allowed = methodsForProtocol(next)
  if (!allowed.includes(method.value)) {
    method.value = allowed[0] ?? 'GET'
  }
  if (protocolFamily(next) === 'tcp') {
    requestTab.value = 'body'
    responseTab.value = 'body'
    bodyFormat.value = 'raw'
    return
  }
  if (protocolFamily(next) === 'grpc') {
    if (requestTab.value !== 'message' && requestTab.value !== 'metadata') {
      requestTab.value = 'message'
    }
    bodyFormat.value = 'raw'
    if (!grpcServices.value.length) {
      applyGrpcMetadata([])
      if (!bodyRaw.value.trim()) bodyRaw.value = '{}'
    }
    return
  }
  if (requestTab.value === 'message' || requestTab.value === 'metadata') {
    requestTab.value = 'body'
  }
  if (protocolFamily(next) === 'ws') {
    if (requestTab.value === 'authorization') requestTab.value = 'body'
    if (bodyFormat.value !== 'raw') bodyFormat.value = 'raw'
  }
})

const urlBase = ref('')
/** Raw URL bar text. Kept as typed while editing; rebuilt only when Params change. */
const urlBarText = ref('')
/** True while parseUrlInput is applying bar → params (skip params → bar rebuild). */
let syncingUrlFromBar = false
let syncingUrlFromBarToken = 0
const name = ref('')
const folderId = ref<string | number | null>(null)
const requestTab = ref<RequestTabId>('body')
watch(requestTab, () => {
  if (editorReady.value && trackDirty.value) emit('state-change')
})
const bodyFormat = ref<BodyFormat>('none')
const bodyRaw = ref('')
const rawBodyEditorRef = ref<{ formatContent: () => boolean } | null>(null)
const protoFileRef = ref<HTMLInputElement | null>(null)
const grpcProtoName = ref('')
const grpcProtoSource = ref('')
const grpcPackage = ref('')
const grpcServices = ref<GrpcService[]>([])
const grpcSelectedRpc = ref('')
const grpcRpcOptions = computed(() =>
  grpcServices.value.flatMap((svc) =>
    svc.methods.map((m) => ({
      value: m.rpc_path,
      label: m.rpc_path,
    })),
  ),
)
const validationDialogOpen = ref(false)
const validationDialogTitle = ref('')
const validationDialogMessage = ref('')

function showValidation(message: string, title?: string) {
  validationDialogTitle.value = title ?? t('create.validationTitle')
  validationDialogMessage.value = message
  validationDialogOpen.value = true
}
const formDataFields = ref<FormDataRow[]>([emptyParamRow()])
const workspaceDictionaries = ref<DictionaryEntryRow[]>([])
let workspaceDictionariesWorkspaceId: number | null = null

async function refreshWorkspaceDictionaries(force = false) {
  const wsId = props.workspaceId
  if (!wsId) {
    workspaceDictionaries.value = []
    workspaceDictionariesWorkspaceId = null
    return
  }
  if (!force && workspaceDictionariesWorkspaceId === wsId) {
    return
  }
  try {
    workspaceDictionaries.value = await invoke<DictionaryEntryRow[]>('list_workspace_dictionaries', {
      workspaceId: wsId,
    })
    workspaceDictionariesWorkspaceId = wsId
  } catch {
    workspaceDictionaries.value = []
    workspaceDictionariesWorkspaceId = null
  }
}

function formDataRowDictMatched(name: string) {
  return paramHasDictMatch(workspaceDictionaries.value, name)
}

function applyDictionaryToFormDataRow(idx: number, entry: DictionaryEntryRow) {
  const row = formDataFields.value[idx]
  if (!row) return
  row.name = entry.name
  row.description = entry.description ?? ''
  // Keep type as-is. Only fill value when empty (text rows only).
  if (row.type !== 'file' && !row.example.trim()) {
    const fallback = (entry.default_value ?? '').trim()
    if (fallback) row.example = fallback
  }
  onFormDataChange(idx)
  emit('state-change')
}

function applyDictionaryDescriptionsToAllFormData() {
  const count = applyDictDescriptionsToFormData(formDataFields.value, workspaceDictionaries.value)
  if (count > 0) {
    normalizeFormDataFields()
    emit('state-change')
    showToast(t('dict.applyAllFormDataSuccess', { count }), 1500, 'success')
  } else {
    showToast(t('dict.applyAllFormDataNone'), 1600, 'warning')
  }
}

watch(
  () => [props.workspaceId, bodyFormat.value] as const,
  ([, format]) => {
    if (format === 'form-data') void refreshWorkspaceDictionaries(true)
  },
  { immediate: true },
)
const importJsonDialogOpen = ref(false)
const paramTableEl = ref<HTMLElement | null>(null)
const {
  widths: tableColWidths,
  start: startTableColResize,
  fitToWidth: fitTableColWidths,
} = useColumnResize(
  'request_table_col_widths',
  { key: 300, type: 90, value: 400, desc: 400 }, // default
  { key: 150, type: 90, value: 200, desc: 80 },  // min
  { key: 500, type: 140, value: 700, desc: 500 }, // max
)

const paramGridColumns = computed(
  () =>
    `40px ${tableColWidths.value.key}px ${tableColWidths.value.value}px ${tableColWidths.value.desc}px 40px`,
)
const formDataGridColumns = computed(
  () =>
    `40px ${tableColWidths.value.key}px ${tableColWidths.value.type}px ${tableColWidths.value.value}px ${tableColWidths.value.desc}px 72px`,
)

function currentParamTableLayout(): 'params' | 'form-data' {
  return requestTab.value === 'body' && bodyFormat.value === 'form-data' ? 'form-data' : 'params'
}

function fitActiveParamTable() {
  const el = paramTableEl.value
  if (!el) return
  fitTableColWidths(el.clientWidth, currentParamTableLayout())
}

let paramTableRo: ResizeObserver | null = null

watch(
  paramTableEl,
  (el) => {
    if (paramTableRo) {
      paramTableRo.disconnect()
      paramTableRo = null
    }
    if (!el || typeof ResizeObserver === 'undefined') return
    paramTableRo = new ResizeObserver(() => fitActiveParamTable())
    paramTableRo.observe(el)
    fitActiveParamTable()
  },
)

const requestHeaders = ref<HeaderRow[]>([defaultHeaderRow()])
const showHiddenHeaders = ref(false)
const disabledAutoHeaders = ref<Set<string>>(new Set())
const queryParams = ref<QueryParamRow[]>([defaultQueryRow()])

function selectAllState(rows: { enabled?: boolean }[]) {
  const total = rows.length
  const enabled = rows.filter((r) => r.enabled !== false).length
  return {
    checked: total > 0 && enabled === total,
    indeterminate: enabled > 0 && enabled < total,
  }
}

const queryParamsSelectAll = computed(() => selectAllState(queryParams.value))
const requestHeadersSelectAll = computed(() => selectAllState(requestHeaders.value))
const formDataSelectAll = computed(() => selectAllState(formDataFields.value))

function setCheckboxIndeterminate(el: unknown, indeterminate: boolean) {
  if (el instanceof HTMLInputElement) el.indeterminate = indeterminate
}

function setAllRowsEnabled(rows: { enabled: boolean }[], enabled: boolean) {
  for (const row of rows) row.enabled = enabled
}
const responseHeaders = ref<ParamRow[]>([emptyRow()])
const resultName = ref('')
const resultStatus = ref('200')
const resultSchema = ref('')
const exampleName = ref('')
const exampleStatus = ref('200')
const exampleBody = ref('')

const authConfig = reactive<AuthConfig>(emptyAuthConfig('inherit'))
const folderAuthConfig = reactive<AuthConfig>(emptyAuthConfig())
const folderAuthLoadedFor = ref<number | null>(null)
const authSignedHeaders = ref<Array<{ key: string; value: string }>>([])

function resetAuthConfig() {
  Object.assign(authConfig, emptyAuthConfig('inherit'))
  authSignedHeaders.value = []
}

function resolvedFolderIdNum(): number | null {
  const fid =
    folderId.value == null || folderId.value === '' ? null : Number(folderId.value)
  if (fid == null || !Number.isFinite(fid) || fid === 0) return null
  return fid
}

async function ensureFolderAuth(force = false) {
  const fid = resolvedFolderIdNum()
  if (fid == null) {
    Object.assign(folderAuthConfig, emptyAuthConfig())
    folderAuthLoadedFor.value = null
    return
  }
  if (!force && folderAuthLoadedFor.value === fid) return
  try {
    const settings = await invoke<{ authorization?: Record<string, unknown> }>(
      'get_folder_settings',
      { folderId: fid },
    )
    Object.assign(folderAuthConfig, authConfigFromPersisted(settings.authorization))
    folderAuthLoadedFor.value = fid
  } catch {
    Object.assign(folderAuthConfig, emptyAuthConfig())
    folderAuthLoadedFor.value = fid
  }
}

watch(
  () => resolvedFolderIdNum(),
  () => {
    void ensureFolderAuth(true)
  },
  { immediate: true },
)

watch(requestTab, (tab) => {
  if (tab === 'authorization') void ensureFolderAuth(true)
})

function autoHeaderContext() {
  const effective = resolveEffectiveAuthConfig(authConfig, folderAuthConfig)
  const syncAuth = effective
    ? previewAuthSync(substituteAuthConfig(effective, envVarMap.value))
    : { headers: [], query: [] }
  return {
    url: applyEnvVars(displayUrl.value.trim(), envVarMap.value),
    bodyFormat: bodyFormat.value,
    rawBody: bodyFormat.value === 'raw' ? stripJsonComments(bodyRaw.value) : bodyRaw.value,
    authConfig,
    authHeaders: authSignedHeaders.value.length ? authSignedHeaders.value : syncAuth.headers,
    userHeaders: requestHeaders.value.map((h) => ({
      key: h.name,
      enabled: h.enabled,
    })),
    disabledAutoHeaders: disabledAutoHeaders.value,
  }
}

function autoHeaderEnabled(key: string) {
  return isAutoHeaderEnabled(autoHeaderContext(), key)
}

function setAutoHeaderEnabled(key: string, enabled: boolean) {
  const normalized = key.trim().toLowerCase()
  if (!normalized) return
  const next = new Set(disabledAutoHeaders.value)
  if (enabled) next.delete(normalized)
  else next.add(normalized)
  disabledAutoHeaders.value = next
}

const hiddenHeaders = computed(() => (isGrpc.value ? [] : buildAutoHeaders(autoHeaderContext())))

const headerTabCount = computed(() => {
  const userCount = requestHeaders.value.filter((r) => r.name.trim() && r.enabled !== false).length
  const autoCount = hiddenHeaders.value.filter((h) => autoHeaderEnabled(h.key)).length
  return userCount + autoCount
})

type ResponseBodyType = 'JSON' | 'Text'

const response = ref<SendResponse | null>(null)
const responseTab = ref<'body' | 'headers'>('body')
const responseBodyType = ref<ResponseBodyType>('JSON')
const responseScrollTop = ref(0)
const responseBodyEditorRef = ref<{
  getScrollTop: () => number
  setScrollTop: (top: number) => void
} | null>(null)
const responseBodyTypes = computed(() => [
  { value: 'JSON' as const, label: t('response.bodyJson') },
  { value: 'Text' as const, label: t('response.bodyText') },
])

const responseDisplayBody = computed(() => {
  const raw = response.value?.body ?? ''
  if (responseBodyType.value !== 'JSON') return raw
  return formatJsonLenient(raw.trim()) ?? raw
})

function onResponseBodyScroll(top: number) {
  responseScrollTop.value = top
}

function restoreResponseBodyScroll(top = responseScrollTop.value) {
  const next = Math.max(0, Number(top) || 0)
  responseScrollTop.value = next
  void nextTick(() => {
    void nextTick(() => {
      responseBodyEditorRef.value?.setScrollTop(next)
    })
  })
}

watch(responseTab, (tab) => {
  if (tab === 'body' && response.value && !isSendError.value) {
    restoreResponseBodyScroll()
  }
})

watch(responseDisplayBody, () => {
  // Doc rewrite resets CM scroll; re-apply after content settles when we have a saved offset.
  if (responseTab.value === 'body' && responseScrollTop.value > 0) {
    restoreResponseBodyScroll()
  }
})

const responseBodySize = computed(() => {
  const bytes = response.value?.socketBytes ?? new TextEncoder().encode(response.value?.body ?? '').length
  if (bytes < 1024) return `${bytes} B`
  return `${(bytes / 1024).toFixed(1)} KB`
})

function detectResponseBodyType(body: string): ResponseBodyType {
  const trimmed = body.trim()
  if (!trimmed) return 'Text'
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    if (formatJsonLenient(trimmed)) return 'JSON'
  }
  return 'Text'
}

const isSendError = computed(() => Boolean(response.value?.error) ||
  (response.value?.status === 0 && response.value.socketBytes == null))

const responseStatusClass = computed(() => {
  if (response.value?.socketBytes != null) return 'ok'
  const s = response.value?.status ?? 0
  if (response.value?.error || s === 0) return 'err'
  if (s >= 200 && s < 300) return 'ok'
  if (s >= 400) return 'err'
  return 'warn'
})

function invokeErrorMessage(e: unknown): string {
  if (typeof e === 'string' && e.trim()) return e.trim()
  if (e instanceof Error && e.message.trim()) return e.message.trim()
  if (e && typeof e === 'object' && 'message' in e) {
    const msg = String((e as { message: unknown }).message ?? '').trim()
    if (msg) return msg
  }
  const fallback = String(e ?? '').trim()
  return fallback && fallback !== '[object Object]' ? fallback : 'request failed'
}

function applySendError(e: unknown, durationMs = 0) {
  responseScrollTop.value = 0
  response.value = {
    status: 0,
    status_text: 'Error',
    headers: [],
    body: invokeErrorMessage(e),
    duration_ms: durationMs,
    history_id: 0,
    error: true,
  }
  responseBodyType.value = 'Text'
  responseTab.value = 'body'
}

function emptyRow(): ParamRow {
  return { name: '', type: 'string', required: false, description: '', example: '' }
}

function defaultHeaderRow(): HeaderRow {
  return emptyParamRow()
}

function emptyParamRow(): QueryParamRow {
  return { ...emptyRow(), enabled: true }
}

function isLegacyDefaultJsonContentType(rows: HeaderRow[]) {
  const named = rows.filter((r) => r.name.trim())
  if (named.length !== 1) return false
  const row = named[0]
  return (
    row.name.trim().toLowerCase() === 'content-type' &&
    row.example.trim().toLowerCase() === 'application/json' &&
    !row.description.trim()
  )
}

function defaultQueryRow(): QueryParamRow {
  return emptyParamRow()
}

function isParamRowEmpty(row: Pick<QueryParamRow, 'name' | 'example' | 'description'>) {
  return !row.name.trim() && !row.example.trim() && !row.description.trim()
}

function normalizeQueryParams() {
  const rows = queryParams.value
  while (
    rows.length > 1 &&
    isParamRowEmpty(rows[rows.length - 1]) &&
    isParamRowEmpty(rows[rows.length - 2])
  ) {
    rows.pop()
  }
  if (!rows.length || !isParamRowEmpty(rows[rows.length - 1])) {
    rows.push(emptyParamRow())
  }
}

function normalizeRequestHeaders() {
  const rows = requestHeaders.value
  while (
    rows.length > 1 &&
    isParamRowEmpty(rows[rows.length - 1]) &&
    isParamRowEmpty(rows[rows.length - 2])
  ) {
    rows.pop()
  }
  if (!rows.length || !isParamRowEmpty(rows[rows.length - 1])) {
    rows.push(emptyParamRow())
  }
}

function normalizeFormDataFields() {
  const rows = formDataFields.value
  while (
    rows.length > 1 &&
    isParamRowEmpty(rows[rows.length - 1]) &&
    isParamRowEmpty(rows[rows.length - 2])
  ) {
    rows.pop()
  }
  if (!rows.length || !isParamRowEmpty(rows[rows.length - 1])) {
    rows.push(emptyParamRow())
  }
}

function onImportFormDataJson(payload: { mode: FormDataImportMode; jsonText: string }) {
  try {
    const imported = applyFormDataJsonImport(formDataFields.value, payload.jsonText, payload.mode)
    formDataFields.value = imported.map((row) => ({
      name: row.name,
      type: row.type,
      example: row.example,
      description: row.description,
      required: row.required,
      enabled: row.enabled,
      fileData: row.type === 'file' ? row.fileData : undefined,
      fileName: row.type === 'file' ? row.fileName : undefined,
    }))
    normalizeFormDataFields()
    importJsonDialogOpen.value = false
    showToast(t('request.importJsonSuccess'), 1500, 'success')
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'empty') {
        showToast(t('request.importJsonEmpty'), 1600, 'warning')
        return
      }
      if (error.message === 'root-object') {
        showToast(t('request.importJsonRootInvalid'), 1600, 'warning')
        return
      }
    }
    showToast(t('request.importJsonInvalid'), 1600, 'warning')
  }
}

function onFormDataChange(idx: number) {
  if (idx !== formDataFields.value.length - 1) return
  if (isParamRowEmpty(formDataFields.value[idx])) return
  normalizeFormDataFields()
}

const FORM_DATA_VALUE_MAX_HEIGHT = 240

function formDataValueShell(el: HTMLTextAreaElement): HTMLElement | null {
  return el.closest('.param-table__value-shell') as HTMLElement | null
}

function formDataValueMaxWidthPx(el: HTMLTextAreaElement): number {
  const cell = el.closest('.param-table__value') as HTMLElement | null
  const table = el.closest('.param-table') as HTMLElement | null
  if (!cell || !table) return Math.max(el.offsetWidth, 160)
  const cellRect = cell.getBoundingClientRect()
  const tableRect = table.getBoundingClientRect()
  // Allow growing past the Value column up to near the table's right edge.
  return Math.max(Math.floor(tableRect.right - cellRect.left - 18), Math.floor(cellRect.width - 12), 160)
}

/**
 * Nearest real scroller. Form-data scrolls `.body-pane > .param-table`;
 * Params/Headers scroll `.interface-request-content`. Never prefer a parent
 * that is not currently scrollable.
 */
function findValueScrollParent(el: HTMLElement): HTMLElement | null {
  let node: HTMLElement | null = el.parentElement
  while (node && node !== document.body) {
    const { overflowY } = getComputedStyle(node)
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      node.scrollHeight > node.clientHeight + 1
    ) {
      return node
    }
    node = node.parentElement
  }
  return (el.closest('.interface-request-content') as HTMLElement | null) ?? null
}

/** Scroll the least amount so `el` is fully visible inside `scroller`. */
function ensureVisibleNearest(el: HTMLElement, scroller: HTMLElement, pad = 8) {
  const sRect = scroller.getBoundingClientRect()
  const eRect = el.getBoundingClientRect()
  if (eRect.top < sRect.top + pad) {
    scroller.scrollTop += eRect.top - sRect.top - pad
  } else if (eRect.bottom > sRect.bottom - pad) {
    scroller.scrollTop += eRect.bottom - sRect.bottom + pad
  }
}

type ValueWheelState = {
  shell: HTMLElement | null
  scroller: HTMLElement | null
  canSelfScroll: boolean
  passthroughTimer: ReturnType<typeof setTimeout> | null
  sizeRo: ResizeObserver | null
  onWheel: (event: WheelEvent) => void
}

const valueWheelState = new WeakMap<HTMLTextAreaElement, ValueWheelState>()

function wheelDeltaY(event: WheelEvent, pageSize: number): number {
  // Keep trackpad pixel deltas; normalize line/page modes for mouse wheels.
  if (event.deltaMode === 1) return event.deltaY * 16
  if (event.deltaMode === 2) return event.deltaY * pageSize
  return event.deltaY
}

function refreshValueWheelSelfScroll(el: HTMLTextAreaElement, state: ValueWheelState) {
  state.canSelfScroll = el.scrollHeight > el.clientHeight + 1
}

function setValueOverlayPassthrough(state: ValueWheelState, on: boolean) {
  const target = state.shell
  if (!target) return
  // Must clear the whole overlay (shell), not only the textarea — otherwise
  // later wheel events hit the shell and never reach the table scroller.
  target.style.pointerEvents = on ? 'none' : ''
}

function bindValueWheelForward(el: HTMLTextAreaElement) {
  if (valueWheelState.has(el)) return

  const shell = formDataValueShell(el)
  const state: ValueWheelState = {
    shell,
    scroller: findValueScrollParent(el),
    canSelfScroll: false,
    passthroughTimer: null,
    sizeRo: null,
    onWheel: (event: WheelEvent) => {
      const scroller = state.scroller ?? findValueScrollParent(el)
      if (!scroller) return
      state.scroller = scroller

      if (state.canSelfScroll) {
        const atTop = el.scrollTop <= 0
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1
        if ((event.deltaY < 0 && !atTop) || (event.deltaY > 0 && !atBottom)) {
          return
        }
      }

      // Non-passive: focused value overlay otherwise swallows the wheel.
      event.preventDefault()
      // First tick: scroll immediately (no rAF lag). Then punch through the
      // overlay so the rest of the gesture uses native table scrolling.
      scroller.scrollTop += wheelDeltaY(event, scroller.clientHeight)
      setValueOverlayPassthrough(state, true)
      if (state.passthroughTimer != null) clearTimeout(state.passthroughTimer)
      state.passthroughTimer = window.setTimeout(() => {
        setValueOverlayPassthrough(state, false)
        state.passthroughTimer = null
      }, 160)
    },
  }

  refreshValueWheelSelfScroll(el, state)
  if (shell && typeof ResizeObserver !== 'undefined') {
    // User may drag-resize the shell; keep canSelfScroll in sync.
    state.sizeRo = new ResizeObserver(() => refreshValueWheelSelfScroll(el, state))
    state.sizeRo.observe(shell)
  }

  el.addEventListener('wheel', state.onWheel, { passive: false })
  shell?.addEventListener('wheel', state.onWheel, { passive: false })
  valueWheelState.set(el, state)
}

function unbindValueWheelForward(el: HTMLTextAreaElement) {
  const state = valueWheelState.get(el)
  if (!state) return
  el.removeEventListener('wheel', state.onWheel)
  state.shell?.removeEventListener('wheel', state.onWheel)
  state.sizeRo?.disconnect()
  if (state.passthroughTimer != null) clearTimeout(state.passthroughTimer)
  setValueOverlayPassthrough(state, false)
  valueWheelState.delete(el)
}

function syncValueWheelSelfScroll(el: HTMLTextAreaElement, canSelfScroll: boolean) {
  const state = valueWheelState.get(el)
  if (state) state.canSelfScroll = canSelfScroll
}

function resizeFormDataValueInput(el: HTMLTextAreaElement, expanded: boolean) {
  const shell = formDataValueShell(el)
  if (!shell) return
  if (!expanded) {
    shell.style.height = ''
    shell.style.width = ''
    shell.style.maxWidth = ''
    el.style.height = ''
    el.style.overflowY = ''
    syncValueWheelSelfScroll(el, false)
    return
  }
  shell.style.maxWidth = `${formDataValueMaxWidthPx(el)}px`
  el.style.overflowY = 'hidden'
  el.style.height = 'auto'
  const needed = el.scrollHeight + 2
  const next = Math.min(Math.max(needed, 34), FORM_DATA_VALUE_MAX_HEIGHT)
  shell.style.height = `${next}px`
  el.style.height = '100%'
  const canSelfScroll = needed > FORM_DATA_VALUE_MAX_HEIGHT
  el.style.overflowY = canSelfScroll ? 'auto' : 'hidden'
  syncValueWheelSelfScroll(el, canSelfScroll)
}

/**
 * Block the browser's default focus+scrollIntoView, then focus without scrolling.
 * Already-focused clicks keep native caret placement.
 */
function onExpandableValueMouseDown(event: MouseEvent) {
  if (event.button !== 0) return
  const el = event.currentTarget as HTMLTextAreaElement
  if (document.activeElement === el) return

  event.preventDefault()
  const scroller = findValueScrollParent(el)
  const savedTop = scroller?.scrollTop ?? 0
  el.focus({ preventScroll: true })
  if (scroller) scroller.scrollTop = savedTop

  // Best-effort caret at click (textarea support varies by engine).
  try {
    const doc = document as Document & {
      caretPositionFromPoint?: (
        x: number,
        y: number,
      ) => { offsetNode: Node | null; offset: number } | null
      caretRangeFromPoint?: (x: number, y: number) => Range | null
    }
    if (typeof doc.caretPositionFromPoint === 'function') {
      const pos = doc.caretPositionFromPoint(event.clientX, event.clientY)
      if (pos && (pos.offsetNode === el || el.contains(pos.offsetNode))) {
        el.setSelectionRange(pos.offset, pos.offset)
        return
      }
    }
    if (typeof doc.caretRangeFromPoint === 'function') {
      const range = doc.caretRangeFromPoint(event.clientX, event.clientY)
      if (range && (range.startContainer === el || el.contains(range.startContainer))) {
        el.setSelectionRange(range.startOffset, range.startOffset)
      }
    }
  } catch {
    // Ignore — caret stays at default.
  }
}

function onExpandableValueFocus(event: FocusEvent) {
  const el = event.target as HTMLTextAreaElement
  bindValueWheelForward(el)
  const scroller = findValueScrollParent(el)
  requestAnimationFrame(() => {
    if (document.activeElement !== el) return
    resizeFormDataValueInput(el, true)
    if (!scroller) return
    // Only nudge if the expanded box is clipped — never jump to top.
    const target = formDataValueShell(el) ?? el
    ensureVisibleNearest(target, scroller, 8)
  })
}

function onExpandableValueBlur(event: FocusEvent) {
  const el = event.target as HTMLTextAreaElement
  unbindValueWheelForward(el)
  resizeFormDataValueInput(el, false)
}

function onFormDataValueInput(idx: number, event: Event) {
  onFormDataChange(idx)
  const el = event.target as HTMLTextAreaElement
  if (document.activeElement === el) {
    resizeFormDataValueInput(el, true)
  }
}

function onQueryParamValueInput(idx: number, event: Event) {
  onQueryParamChange(idx)
  const el = event.target as HTMLTextAreaElement
  if (document.activeElement === el) {
    resizeFormDataValueInput(el, true)
  }
}

function onHeaderValueInput(idx: number, event: Event) {
  onHeaderChange(idx)
  const el = event.target as HTMLTextAreaElement
  if (document.activeElement === el) {
    resizeFormDataValueInput(el, true)
  }
}

function onFormDataTypeChange(idx: number) {
  const row = formDataFields.value[idx]
  if (row.type === 'file') {
    row.example = ''
    row.fileData = undefined
    row.fileName = undefined
  } else {
    row.fileData = undefined
    row.fileName = undefined
  }
  onFormDataChange(idx)
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result ?? '')
      const comma = result.indexOf(',')
      resolve(comma >= 0 ? result.slice(comma + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('failed to read file'))
    reader.readAsDataURL(file)
  })
}

async function onFormDataFileChange(idx: number, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const row = formDataFields.value[idx]
  if (!file) {
    row.example = ''
    row.fileName = undefined
    row.fileData = undefined
    onFormDataChange(idx)
    return
  }
  try {
    row.example = file.name
    row.fileName = file.name
    row.fileData = await readFileAsBase64(file)
  } catch {
    row.example = ''
    row.fileName = undefined
    row.fileData = undefined
    showToast(t('request.formDataFileMissing', { name: row.name.trim() || t('common.key') }), 1800, 'warning')
  }
  onFormDataChange(idx)
}

function removeFormDataRow(idx: number) {
  if (formDataFields.value.length <= 1) return
  formDataFields.value.splice(idx, 1)
  normalizeFormDataFields()
}

function hasFormDataContent(fields: FormDataRow[]) {
  return fields.some(
    (r) =>
      r.enabled !== false &&
      (r.name.trim() || r.example.trim() || r.description.trim()),
  )
}

function resolveBodyFormat(raw: string, fields: FormDataRow[]): BodyFormat {
  if (hasFormDataContent(fields)) return 'form-data'
  if (raw.trim()) return 'raw'
  return 'none'
}

function formatBodyRaw() {
  rawBodyEditorRef.value?.formatContent()
}

function autoGenerateGrpcMessage() {
  const method = findGrpcMethod(currentGrpcCatalog(), grpcSelectedRpc.value)
  const next = fillGrpcMessageSamples(bodyRaw.value, method?.message ?? '')
  if (!next) {
    showToast(t('grpc.autoGenerateEmpty'), 1600, 'warning')
    return
  }
  bodyRaw.value = next
}

function buildRequestBodyForSend(): string | null {
  if (bodyFormat.value === 'none') return null
  if (bodyFormat.value === 'raw') {
    const raw = bodyRaw.value
    if (!raw) return null
    return stripJsonComments(raw)
  }
  return null
}

function buildFormDataForSend(): FormDataSendField[] | null {
  if (bodyFormat.value !== 'form-data') return null
  const fields = formDataFields.value.filter((r) => r.enabled !== false && r.name.trim())
  if (!fields.length) return null

  const result: FormDataSendField[] = []
  for (const row of fields) {
    const name = applyEnvVars(row.name.trim(), envVarMap.value)
    if (row.type === 'file') {
      if (!row.fileData) {
        throw new Error(t('request.formDataFileMissing', { name }))
      }
      result.push({
        name,
        value: '',
        type: 'file',
        file_name: row.fileName || row.example || 'file',
        file_data: row.fileData,
      })
    } else {
      result.push({
        name,
        value: applyEnvVars(row.example, envVarMap.value),
        type: 'string',
      })
    }
  }
  return result.length ? result : null
}

function onQueryParamChange(idx: number) {
  if (idx !== queryParams.value.length - 1) return
  if (isParamRowEmpty(queryParams.value[idx])) return
  normalizeQueryParams()
}

function onHeaderChange(idx: number) {
  if (idx !== requestHeaders.value.length - 1) return
  if (isParamRowEmpty(requestHeaders.value[idx])) return
  normalizeRequestHeaders()
}

function removeQueryRow(idx: number) {
  if (queryParams.value.length <= 1) return
  queryParams.value.splice(idx, 1)
  normalizeQueryParams()
}

function removeHeaderRow(idx: number) {
  if (requestHeaders.value.length <= 1) return
  requestHeaders.value.splice(idx, 1)
  normalizeRequestHeaders()
}

/** Pass-through: keep query key/value text exactly as shown in Params / URL. */
function encodeQueryComponent(value: string) {
  return value
}

function buildQuerySuffix() {
  const params = queryParams.value.filter((r) => r.enabled !== false && r.name.trim())
  if (!params.length) return ''
  const qs = params
    .map((r) => `${encodeQueryComponent(r.name.trim())}=${encodeQueryComponent(r.example)}`)
    .join('&')
  return `?${qs}`
}

/** Normal query names: letters/digits/._- (e.g. asd23-32, foo.bar, 2). */
function isPlainQueryKey(name: string) {
  return /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(name)
}

/**
 * From a segment like "*(**)($%#b=fasdasd", pull a plain key at the end ("b")
 * so junk before it can fold into the previous value.
 */
function extractTrailingPlainKey(beforeEq: string): { prefix: string; key: string } | null {
  if (!beforeEq) return { prefix: '', key: '' }
  if (isPlainQueryKey(beforeEq)) return { prefix: '', key: beforeEq }
  const m = beforeEq.match(/([A-Za-z0-9_][A-Za-z0-9_.-]*)$/)
  if (!m) return null
  const key = m[1]
  return { prefix: beforeEq.slice(0, beforeEq.length - key.length), key }
}

function appendToLastQueryValue(rows: QueryParamRow[], text: string) {
  if (!rows.length || !text) return
  rows[rows.length - 1].example += text
}

function syncUrlBarFromParams() {
  if (syncingUrlFromBar) return
  urlBarText.value = `${urlBase.value}${buildQuerySuffix()}`
}

watch(queryParams, syncUrlBarFromParams, { deep: true })

const displayUrl = computed({
  get() {
    return urlBarText.value
  },
  set(val: string) {
    parseUrlInput(val)
  },
})

const highlightedUrlHtml = computed(() => {
  const raw = displayUrl.value
  if (!raw) return ''
  const ranges = findUrlVarRanges(raw)
  if (!ranges.length) return escapeHtml(raw)
  let html = ''
  let last = 0
  for (const range of ranges) {
    html += escapeHtml(raw.slice(last, range.start))
    const full = raw.slice(range.start, range.end)
    const cls = range.ok ? 'url-var--ok' : 'url-var--missing'
    const parts = full.match(/^(\{\{\s*)([\s\S]*?)(\s*\}\})$/)
    html += parts
      ? `<span class="url-var ${cls}"><span class="url-var__mark">${escapeHtml(parts[1])}</span>${escapeHtml(parts[2])}<span class="url-var__mark">${escapeHtml(parts[3])}</span></span>`
      : `<span class="url-var ${cls}">${escapeHtml(full)}</span>`
    last = range.end
  }
  html += escapeHtml(raw.slice(last))
  return html || '&nbsp;'
})

watch(displayUrl, () => {
  hideUrlVarTip()
  urlVarHoverKey = null
  urlVarHitBoxesFor = ''
  syncUrlCaret()
})

function clearQueryParams() {
  queryParams.value = [emptyParamRow()]
  normalizeQueryParams()
}

function applyParsedCurl(parsed: ParsedCurl) {
  method.value = (parsed.method || 'GET').toUpperCase()
  parseUrlInput(parsed.url || '')

  if (parsed.headers.length) {
    requestHeaders.value = parsed.headers.map((h) => ({
      ...emptyRow(),
      name: h.key,
      example: h.value,
      enabled: true,
    }))
  } else {
    requestHeaders.value = [emptyParamRow()]
  }
  normalizeRequestHeaders()

  // Prefer explicit Authorization header from curl over auth pane to avoid duplicates.
  resetAuthConfig()

  if (parsed.formData?.length) {
    bodyFormat.value = 'form-data'
    bodyRaw.value = ''
    formDataFields.value = parsed.formData.map((f) => ({
      ...emptyRow(),
      name: f.name,
      type: f.type,
      example: f.value,
      enabled: true,
    }))
    normalizeFormDataFields()
    requestTab.value = 'body'
  } else if (parsed.body != null && parsed.body !== '') {
    bodyFormat.value = 'raw'
    bodyRaw.value = parsed.body
    formDataFields.value = [emptyParamRow()]
    normalizeFormDataFields()
    requestTab.value = 'body'
  } else {
    bodyFormat.value = 'none'
    bodyRaw.value = ''
    formDataFields.value = [emptyParamRow()]
    normalizeFormDataFields()
    requestTab.value = parsed.headers.length ? 'headers' : 'params'
  }

  showToast(t('request.curlImported'), 1800, 'success')
}

function onUrlPaste(e: ClipboardEvent) {
  if (urlLocked.value) {
    e.preventDefault()
    return
  }
  const text = e.clipboardData?.getData('text') ?? ''
  if (looksLikeCurl(text)) {
    const parsed = parseCurl(text)
    if (!parsed) return
    e.preventDefault()
    urlUndo.checkpoint(urlSnapshot())
    applyParsedCurl(parsed)
    void nextTick(() => urlUndo.commit(urlSnapshot()))
    return
  }

  // Copied URLs often start with a leading CR/LF; keep it out of the input
  // so the transparent caret overlay does not drift (looks like a trailing space).
  const trimmed = text.replace(/^\uFEFF/, '').trim()
  if (trimmed === text) return
  e.preventDefault()
  urlUndo.checkpoint(urlSnapshot())
  const el = urlInputRef.value
  const cur = displayUrl.value
  const start = el?.selectionStart ?? cur.length
  const end = el?.selectionEnd ?? start
  parseUrlInput(cur.slice(0, start) + trimmed + cur.slice(end))
  void nextTick(() => {
    if (el) {
      const pos = Math.min(start + trimmed.length, el.value.length)
      try {
        el.setSelectionRange(pos, pos)
      } catch {
        /* ignore */
      }
    }
    urlUndo.commit(urlSnapshot())
  })
}

function parseUrlInput(raw: string) {
  // Strip BOM / leading/trailing whitespace (CR/LF/space). A leading newline
  // survives in <input> value and breaks caret alignment vs the highlight layer.
  raw = raw.replace(/^\uFEFF/, '').trim()
  // Keep the bar text exactly as typed (after trim). Do not rebuild from decoded
  // params on each keystroke — that rewrites incomplete escapes and drops a
  // trailing "?" / "&" before the next segment is entered.
  const syncToken = ++syncingUrlFromBarToken
  syncingUrlFromBar = true
  try {
    if (!raw) {
      urlBase.value = ''
      clearQueryParams()
      return
    }

    // Keep scheme in the URL bar; only update protocol metadata.
    // After create, only allow same-family protocol changes.
    const setProtocolFromUrl = (next: Protocol) => {
      if (!(isCreateMode.value || switchableProtocols(protocol.value, false).includes(next))) {
        return
      }
      const prevFamily = protocolFamily(protocol.value)
      protocol.value = next
      if (prevFamily === 'ws' && protocolFamily(next) !== 'ws') {
        void disconnectWsSession(true)
      }
    }
    if (/^https:\/\//i.test(raw)) {
      setProtocolFromUrl('HTTPS')
    } else if (/^http:\/\//i.test(raw)) {
      setProtocolFromUrl('HTTP')
    } else if (/^wss:\/\//i.test(raw)) {
      setProtocolFromUrl('WS')
    } else if (/^ws:\/\//i.test(raw)) {
      setProtocolFromUrl('WS')
    } else if (/^tcp:\/\//i.test(raw)) {
      setProtocolFromUrl('TCP')
    } else if (/^udp:\/\//i.test(raw)) {
      setProtocolFromUrl('UDP')
    }

    // Everything after the first "?" is query text — including "#", "%", etc.
    // Do not treat "#" as a fragment here; that was putting "#..." into urlBase
    // and prepending it when Params edited the bar.
    const qIndex = raw.indexOf('?')
    if (qIndex === -1) {
      urlBase.value = raw
      clearQueryParams()
      return
    }

    urlBase.value = raw.slice(0, qIndex)
    const search = raw.slice(qIndex + 1)
    if (!search) {
      clearQueryParams()
      return
    }

    const rows: QueryParamRow[] = []
    for (const part of search.split('&')) {
      if (!part) {
        // Consecutive "&&" — keep each extra "&" on the previous value.
        appendToLastQueryValue(rows, '&')
        continue
      }
      const eq = part.indexOf('=')
      if (eq < 0) {
        // No "=": fold into the previous value.
        appendToLastQueryValue(rows, `&${part}`)
        continue
      }

      const before = part.slice(0, eq)
      const after = part.slice(eq + 1)
      const split = extractTrailingPlainKey(before)

      if (split && split.prefix && rows.length) {
        // e.g. "*(**)($%#b=fasdasd" → fold junk into previous, new row key "b"
        appendToLastQueryValue(rows, `&${split.prefix}`)
        rows.push({
          ...emptyRow(),
          name: split.key,
          example: after,
          enabled: true,
        })
        continue
      }

      if (split && !split.prefix) {
        rows.push({
          ...emptyRow(),
          name: split.key,
          example: after,
          enabled: true,
        })
        continue
      }

      // No plain key (or first row with a weird name) — keep as-is, or fold all.
      if (!isPlainQueryKey(before) && rows.length) {
        appendToLastQueryValue(rows, `&${part}`)
        continue
      }

      rows.push({
        ...emptyRow(),
        name: before,
        example: after,
        enabled: true,
      })
    }
    queryParams.value = rows.length ? rows : [emptyParamRow()]
    normalizeQueryParams()
  } finally {
    urlBarText.value = raw
    // queryParams watch flushes after this sync stack; clear the guard next tick
    // so it cannot rewrite typed "?", "&", "#", or raw "%".
    void nextTick(() => {
      if (syncToken === syncingUrlFromBarToken) syncingUrlFromBar = false
    })
  }
}

/** Persist URL as typed (including scheme/host). Never force a leading "/". */
function urlForSave(): string {
  // Previously stripped `https://host` down to path-only; host-only URLs like
  // `https://bucket.oss-accelerate.aliyuncs.com` became "" and vanished on reopen.
  return displayUrl.value.trim()
}

function resolveRequestUrl(rawInput?: string): string | null {
  const raw = (rawInput ?? displayUrl.value).trim()
  if (!raw) return null
  // Absolute URLs keep their own scheme (http(s) / ws(s) / …).
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) {
    try {
      return new URL(raw).href
    } catch {
      return null
    }
  }
  if (raw.startsWith('/')) {
    return null
  }
  const hostPath = raw.replace(/^\/*/, '')
  if (!hostPath) return null
  const schemeMap: Record<string, string> = {
    HTTP: 'http',
    HTTPS: 'https',
    WS: 'ws',
    TCP: 'tcp',
    UDP: 'udp',
    GRPC: 'grpc',
  }
  const scheme = schemeMap[protocol.value] ?? 'http'
  try {
    return new URL(`${scheme}://${hostPath}`).href
  } catch {
    return null
  }
}

/** WS send needs ws/wss. Map http(s) typed in the bar to the websocket scheme. */
function toWebSocketUrl(url: string): string {
  if (/^https:\/\//i.test(url)) return `wss://${url.slice(url.indexOf('://') + 3)}`
  if (/^http:\/\//i.test(url)) return `ws://${url.slice(url.indexOf('://') + 3)}`
  return url
}

const wsCanSend = computed(() => {
  if (bodyFormat.value === 'none') return false
  if (bodyFormat.value === 'raw') return Boolean(bodyRaw.value.trim())
  return false
})

function appendWsMessage(partial: Omit<WsMessageItem, 'id' | 'at'> & { at?: number }) {
  appendWsTabMessage(props.tabId, partial)
  void nextTick(() => {
    const el = wsMessageListRef.value
    if (el) el.scrollTop = el.scrollHeight
  })
}

function clearWsMessages() {
  clearWsTabMessages(props.tabId)
}

function formatWsTime(at: number) {
  try {
    return new Date(at).toLocaleTimeString()
  } catch {
    return String(at)
  }
}

function wsDirectionLabel(direction: WsMessageItem['direction']) {
  if (direction === 'in') return t('response.wsIncoming')
  if (direction === 'out') return t('response.wsOutgoing')
  return t('response.wsSystem')
}

async function disconnectWsSession(_silent = false) {
  await disconnectWsTab(props.tabId)
}

async function onWsConnectToggle() {
  const session = wsSession.value
  if (session.connected || session.sessionId) {
    await disconnectWsSession()
    return
  }
  await refreshEnvVars()
  const substituted = applyEnvVars(displayUrl.value.trim(), envVarMap.value)
  const url = resolveRequestUrl(substituted)
  if (!url) {
    showToast(t('request.invalidUrl'), 1500, 'warning')
    return
  }
  await ensureWsEventListener(t('request.wsDisconnected'))
  session.connecting = true
  session.connectError = false
  session.statusText = ''
  responseTab.value = 'body'
  try {
    const auth = await resolveAuthArtifacts(url)
    const result = await invoke<WsConnectResult>('ws_connect', {
      args: {
        url: toWebSocketUrl(appendQueryToUrl(url, auth.query)),
        headers: buildSendHeaders(auth.headers),
        variables: Object.keys(envVarMap.value).length ? envVarMap.value : null,
        tab_id: props.tabId,
      },
    })
    session.sessionId = result.session_id
    session.responseHeaders = result.headers ?? []
    session.statusText = result.status
      ? `${result.status} ${result.status_text}`
      : result.status_text
    session.connected = true
    session.connectError = false
    // Connected system line also comes from backend event; keep UI responsive immediately.
  } catch (e) {
    session.connectError = true
    session.connected = false
    session.sessionId = null
    const msg = invokeErrorMessage(e)
    session.statusText = msg
    appendWsMessage({
      direction: 'system',
      kind: 'error',
      messageType: 'error',
      data: msg,
    })
  } finally {
    session.connecting = false
    emit('state-change')
  }
}

async function onWsSend() {
  if (!wsConnected.value || !wsSessionId.value) {
    showToast(t('request.wsNeedConnect'), 1500, 'warning')
    return
  }
  const body = bodyFormat.value === 'raw' ? bodyRaw.value : ''
  if (!body.trim()) {
    showToast(t('request.wsEmptyBody'), 1500, 'warning')
    return
  }
  await refreshEnvVars()
  wsSending.value = true
  responseTab.value = 'body'
  try {
    await invoke('ws_send', {
      args: {
        session_id: wsSessionId.value,
        body,
        variables: Object.keys(envVarMap.value).length ? envVarMap.value : null,
      },
    })
  } catch (e) {
    appendWsMessage({
      direction: 'system',
      kind: 'error',
      messageType: 'error',
      data: invokeErrorMessage(e),
    })
  } finally {
    wsSending.value = false
  }
}

function compactParams(rows: Array<ParamRow & { enabled?: boolean }>) {
  return rows
    .filter((r) => r.name.trim())
    .map((r) => ({
      name: r.name.trim(),
      type: r.type,
      required: r.required,
      description: r.description,
      example: r.example,
      enabled: r.enabled !== false,
    }))
}

/** Persist file name only — never base64 payload (keeps tab switch / dirty checks fast). */
function compactFormDataFields(rows: FormDataRow[]) {
  return rows
    .filter((r) => r.name.trim())
    .map((r) => {
      const base = {
        name: r.name.trim(),
        type: r.type,
        required: r.required,
        description: r.description,
        example: r.example,
        enabled: r.enabled !== false,
      }
      if (r.type !== 'file') return base
      return {
        ...base,
        file_name: r.fileName || r.example || undefined,
      }
    })
}

function currentGrpcCatalog(): GrpcCatalog {
  return {
    proto_name: grpcProtoName.value,
    proto_source: grpcProtoSource.value,
    package: grpcPackage.value,
    selected_rpc: grpcSelectedRpc.value,
    services: grpcServices.value,
  }
}

function headersToGrpcMetadata() {
  return compactGrpcMetadata(
    requestHeaders.value.map((r) => ({
      name: r.name,
      example: r.example,
      description: r.description,
      enabled: r.enabled !== false,
    })),
  )
}

function applyGrpcMetadata(rows: ReturnType<typeof normalizeGrpcMetadata>) {
  requestHeaders.value = rows.map((r) => ({
    name: r.name,
    type: 'string',
    required: false,
    description: r.description,
    example: r.example,
    enabled: r.enabled,
  }))
  if (!requestHeaders.value.length) {
    requestHeaders.value = [emptyParamRow()]
  }
  normalizeRequestHeaders()
}

function flushGrpcDraft() {
  const method = findGrpcMethod(currentGrpcCatalog(), grpcSelectedRpc.value)
  if (!method) return
  method.message = bodyRaw.value
  method.metadata = headersToGrpcMetadata()
}

function loadGrpcDraft(rpcPath: string) {
  const method = findGrpcMethod(currentGrpcCatalog(), rpcPath)
  bodyRaw.value = method?.message?.trim() ? method.message : '{}'
  applyGrpcMetadata(normalizeGrpcMetadata(method?.metadata ?? []))
  bodyFormat.value = 'raw'
}

function selectGrpcRpc(rpcPath: string) {
  if (!rpcPath || rpcPath === grpcSelectedRpc.value) return
  flushGrpcDraft()
  grpcSelectedRpc.value = rpcPath
  loadGrpcDraft(rpcPath)
}

function onGrpcRpcChange(value: string | number | null) {
  if (typeof value === 'string' && value) selectGrpcRpc(value)
}

function pickProtoFile() {
  const input = protoFileRef.value
  if (!input) return
  input.value = ''
  input.click()
}

async function onProtoFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const source = await file.text()
    const parsed = await invoke<{
      proto_name: string
      package: string
      services: GrpcService[]
    }>('parse_proto_source', {
      args: { filename: file.name, source },
    })
    applyParsedProto(parsed.proto_name || file.name, source, parsed)
  } catch (e) {
    showValidation(String(e))
  }
}

function applyParsedProto(
  filename: string,
  source: string,
  parsed: { proto_name: string; package: string; services: GrpcService[] },
) {
  protocol.value = 'GRPC'
  method.value = 'GRPC'
  const prevFileStem = grpcProtoName.value.replace(/\.proto$/i, '')
  grpcProtoName.value = parsed.proto_name || filename
  grpcProtoSource.value = source
  grpcPackage.value = parsed.package || ''
  grpcServices.value = (parsed.services ?? []).map((svc) => ({
    name: svc.name,
    full_name: svc.full_name,
    methods: (svc.methods ?? []).map((m) => ({
      ...m,
      message: m.message || '{}',
      metadata: normalizeGrpcMetadata(m.metadata),
    })),
  }))
  const fallbackName = grpcProtoName.value.replace(/\.proto$/i, '')
  if (
    !name.value.trim() ||
    name.value === t('create.api') ||
    (prevFileStem && name.value === prevFileStem)
  ) {
    name.value = fallbackName || name.value
  }
  grpcSelectedRpc.value = firstRpcPath(currentGrpcCatalog())
  loadGrpcDraft(grpcSelectedRpc.value)
  requestTab.value = 'message'
  bodyFormat.value = 'raw'
  showToast(t('grpc.imported'), 1500, 'success')
}

function resetGrpcState() {
  grpcProtoName.value = ''
  grpcProtoSource.value = ''
  grpcPackage.value = ''
  grpcServices.value = []
  grpcSelectedRpc.value = ''
}

function buildDetail() {
  if (isSocket.value) {
    return {
      protocol: protocol.value,
      request_body: {
        format: 'raw',
        raw: bodyRaw.value,
        data_type: (socketHex.value ? 'Hex' : 'Text') + (socketWait.value ? '' : 'SendOnly'),
        fields: [],
      },
    }
  }
  if (isGrpc.value) {
    flushGrpcDraft()
    return {
      protocol: 'GRPC' as const,
      grpc: {
        proto_name: grpcProtoName.value,
        proto_source: grpcProtoSource.value,
        package: grpcPackage.value,
        selected_rpc: grpcSelectedRpc.value,
        services: grpcServices.value.map((svc) => ({
          ...svc,
          methods: svc.methods.map((m) => ({
            ...m,
            metadata: compactGrpcMetadata(m.metadata),
          })),
        })),
      },
    }
  }
  return {
    protocol: protocol.value,
    request_headers: compactParams(requestHeaders.value),
    query_params: compactParams(queryParams.value),
    request_body: {
      format: bodyFormat.value,
      raw: bodyRaw.value,
      data_type: 'Object',
      fields: compactFormDataFields(formDataFields.value),
    },
    authorization: authConfigToPersisted(authConfig),
    response_headers: compactParams(responseHeaders.value),
    response_results: [
      {
        name: resultName.value || t('create.defaultSuccess'),
        status_code: Number(resultStatus.value) || 200,
        format: 'json',
        data_type: 'Object',
        schema_raw: resultSchema.value,
        fields: [],
      },
    ],
    response_examples: [
      {
        name: exampleName.value || t('create.successExample'),
        status_code: Number(exampleStatus.value) || 200,
        content_type: 'application/json',
        body: exampleBody.value,
      },
    ],
  }
}

function buildSendHeaders(authHeaders: Array<{ key: string; value: string }> = []) {
  let headers = requestHeaders.value
    .filter((h) => h.enabled !== false && h.name.trim())
    .map((h) => ({
      key: h.name.trim(),
      value: h.example,
      enabled: true,
    }))

  if (bodyFormat.value === 'form-data') {
    headers = headers.filter((h) => {
      const key = h.key.toLowerCase()
      return key !== 'content-type' && key !== 'content-length' && key !== 'transfer-encoding'
    })
  }

  for (const h of authHeaders) {
    const keyLc = h.key.toLowerCase()
    if (keyLc === 'authorization' && !autoHeaderEnabled('Authorization')) continue
    if (headers.some((x) => x.key.toLowerCase() === keyLc)) continue
    headers.push({ key: h.key, value: h.value, enabled: true })
  }

  if (!isGrpc.value) {
    const ctx = {
      ...autoHeaderContext(),
      authHeaders,
    }
    for (const h of sendableAutoHeaders(ctx)) {
      if (!headers.some((x) => x.key.toLowerCase() === h.key.toLowerCase())) {
        headers.push({ key: h.key, value: h.value, enabled: true })
      }
    }
  }

  return headers
}

async function resolveAuthArtifacts(url: string) {
  const vars = envVarMap.value
  const body =
    bodyFormat.value === 'raw'
      ? applyEnvVars(stripJsonComments(bodyRaw.value), vars)
      : bodyFormat.value === 'form-data'
        ? ''
        : ''
  const contentType =
    bodyFormat.value === 'raw'
      ? 'application/json'
      : bodyFormat.value === 'form-data'
        ? 'multipart/form-data'
        : undefined
  const ctx = {
    method: method.value,
    url,
    body,
    contentType,
  }
  await ensureFolderAuth(true)
  const effective = resolveEffectiveAuthConfig(authConfig, folderAuthConfig)
  if (!effective) return { headers: [], query: [] }
  // Substitute {{vars}} in secrets/tokens before signing — signatures cannot be fixed later.
  return applyAuth(substituteAuthConfig(effective, vars), ctx)
}

function applyInitial(resetUi = false) {
  socketHex.value = false
  socketWait.value = true
  showHiddenHeaders.value = false
  disabledAutoHeaders.value = new Set()
  const init = props.initial
  name.value = init?.name ?? ''
  const initUrl = init?.url ?? ''
  parseUrlInput(initUrl)
  resetUrlUndo()

  const detail = init?.detail
  const d = detail && typeof detail === 'object' ? (detail as Record<string, unknown>) : null
  if (d && isKnownProtocol(d.protocol)) {
    protocol.value = normalizeProtocol(d.protocol)
  } else {
    protocol.value = normalizeProtocol(init?.method ?? 'HTTP')
  }

  const allowed = methodsForProtocol(protocol.value)
  const rawMethod = (init?.method ?? allowed[0] ?? 'POST').toUpperCase()
  method.value = allowed.includes(rawMethod) ? rawMethod : (allowed[0] ?? 'POST')

  const fromInitFolder =
    init?.folder_id != null && Number.isFinite(Number(init.folder_id))
      ? Number(init.folder_id)
      : null
  const fromDetailFolder = d ? Number(d.folder_id) : NaN
  folderId.value =
    fromInitFolder ??
    (Number.isFinite(fromDetailFolder) ? fromDetailFolder : null) ??
    (props.mode === 'create' ? 0 : null)
  const restored = init?.lastResponse ?? null
  response.value = restored
    ? {
        ...restored,
        headers: (restored.headers ?? []).map((h) => ({ ...h })),
      }
    : null
  if (response.value) {
    responseBodyType.value = detectResponseBodyType(response.value.body ?? '')
  }
  responseScrollTop.value =
    typeof init?.responseScrollTop === 'number' && Number.isFinite(init.responseScrollTop)
      ? Math.max(0, init.responseScrollTop)
      : 0
  if (resetUi) {
    requestTab.value = requestTabForProtocol(init?.requestPaneTab, protocol.value)
  }

  if (d) {
    if (Array.isArray(d.request_headers) && d.request_headers.length) {
      const mapped = d.request_headers.map((x: any) => ({
        name: String(x.name ?? ''),
        type: String(x.type ?? 'string'),
        required: !!x.required,
        description: String(x.description ?? ''),
        example: String(x.example ?? ''),
        enabled: x.enabled !== false,
      }))
      requestHeaders.value = isLegacyDefaultJsonContentType(mapped)
        ? [emptyParamRow()]
        : mapped
    } else {
      requestHeaders.value = [defaultHeaderRow()]
    }
    normalizeRequestHeaders()
    if (Array.isArray(d.query_params) && d.query_params.length) {
      queryParams.value = d.query_params.map((x: any) => ({
        name: String(x.name ?? ''),
        type: String(x.type ?? 'string'),
        required: !!x.required,
        description: String(x.description ?? ''),
        example: String(x.example ?? ''),
        enabled: x.enabled !== false,
      }))
    } else if (!queryParams.value.length) {
      queryParams.value = [emptyParamRow()]
    }
    normalizeQueryParams()
    if (Array.isArray(d.response_headers) && d.response_headers.length) {
      responseHeaders.value = d.response_headers.map((x: any) => ({
        name: String(x.name ?? ''),
        type: String(x.type ?? 'string'),
        required: !!x.required,
        description: String(x.description ?? ''),
        example: String(x.example ?? ''),
      }))
    }
    const body = d.request_body as Record<string, unknown> | undefined
    if (body) {
      if (isSocket.value) {
        const type = String(body.data_type ?? '')
        socketHex.value = type.startsWith('Hex')
        socketWait.value = !type.endsWith('SendOnly')
      }
      bodyRaw.value = String(body.raw ?? '')
      if (Array.isArray(body.fields) && body.fields.length) {
        formDataFields.value = (body.fields as any[]).map((x) => {
          const type = x.type === 'file' ? 'file' : 'string'
          const fileName =
            type === 'file'
              ? String(x.file_name ?? x.fileName ?? x.example ?? '').trim() || undefined
              : undefined
          return {
            name: String(x.name ?? ''),
            type,
            required: !!x.required,
            description: String(x.description ?? ''),
            example: String(x.example ?? fileName ?? ''),
            enabled: x.enabled !== false,
            fileName,
            // Never hydrate base64 from saved detail — it freezes tab/interface switching.
            fileData: undefined,
          }
        })
      } else {
        formDataFields.value = [emptyParamRow()]
      }
      normalizeFormDataFields()
      bodyFormat.value = resolveBodyFormat(bodyRaw.value, formDataFields.value)
    } else {
      bodyRaw.value = ''
      formDataFields.value = [emptyParamRow()]
      normalizeFormDataFields()
      bodyFormat.value = 'none'
    }
    Object.assign(
      authConfig,
      authConfigFromPersisted(d.authorization as Record<string, unknown> | undefined, {
        defaultType: 'inherit',
        legacyNoneAsInherit: true,
      }),
    )
    const results = d.response_results as any[] | undefined
    if (results?.[0]) {
      resultName.value = String(results[0].name ?? '')
      resultStatus.value = String(results[0].status_code ?? '200')
      resultSchema.value = String(results[0].schema_raw ?? '')
    }
    const examples = d.response_examples as any[] | undefined
    if (examples?.[0]) {
      exampleName.value = String(examples[0].name ?? '')
      exampleStatus.value = String(examples[0].status_code ?? '200')
      exampleBody.value = String(examples[0].body ?? '')
    }
  } else {
    requestHeaders.value = [defaultHeaderRow()]
    normalizeRequestHeaders()
    queryParams.value = [emptyParamRow()]
    normalizeQueryParams()
    bodyFormat.value = 'none'
    bodyRaw.value = ''
    formDataFields.value = [emptyParamRow()]
    normalizeFormDataFields()
    resetAuthConfig()
    resultName.value = t('create.defaultSuccess')
    exampleName.value = t('create.successExample')
  }

  const catalog = parseGrpcCatalog(d)
  if (isSocket.value) {
    bodyFormat.value = 'raw'
    requestTab.value = 'body'
    responseTab.value = 'body'
  }
  if (protocolFamily(protocol.value) === 'grpc') {
    if (catalog) {
      grpcProtoName.value = catalog.proto_name
      grpcProtoSource.value = catalog.proto_source
      grpcPackage.value = catalog.package
      grpcServices.value = catalog.services
      grpcSelectedRpc.value = catalog.selected_rpc || firstRpcPath(catalog)
      loadGrpcDraft(grpcSelectedRpc.value)
    } else {
      resetGrpcState()
      bodyRaw.value = '{}'
      applyGrpcMetadata([])
    }
    if (requestTab.value !== 'message' && requestTab.value !== 'metadata') {
      requestTab.value = 'message'
    }
    bodyFormat.value = 'raw'
  } else {
    resetGrpcState()
  }

  if (response.value && !isSendError.value && responseTab.value === 'body') {
    restoreResponseBodyScroll(responseScrollTop.value)
  }
}

async function loadFolders() {
  try {
    folders.value = await invoke('list_local_folders', {
      workspaceId: props.workspaceId,
      projectId: props.projectId,
    })
    if (folderId.value == null && props.mode === 'create') {
      folderId.value = 0
    }
  } catch {
    folders.value = []
  }
}

async function onSend() {
  const tab = props.tabId
  await refreshEnvVars()
  if (tab !== props.tabId || !editorAlive || sending.value) return
  const substituted = applyEnvVars(displayUrl.value.trim(), envVarMap.value)
  const url = resolveRequestUrl(substituted)
  if (!url) {
    showToast(t('request.invalidUrl'), 1500, 'warning')
    return
  }
  if (isGrpc.value) {
    flushGrpcDraft()
    if (!grpcProtoSource.value.trim()) {
      showToast(t('grpc.needProto'), 1600, 'warning')
      return
    }
    if (!grpcSelectedRpc.value) {
      showToast(t('grpc.needMethod'), 1600, 'warning')
      return
    }
    const grpcMethod = findGrpcMethod(currentGrpcCatalog(), grpcSelectedRpc.value)
    if (grpcMethod?.client_streaming || grpcMethod?.server_streaming) {
      showToast(t('grpc.streamingUnsupported'), 1800, 'warning')
      return
    }
    const gen = ++sendGeneration
    activeRequestId.value = null
    sending.value = true
    responseScrollTop.value = 0
    response.value = null
    responseTab.value = 'body'
    const grpcStarted = Date.now()
    try {
      const auth = await resolveAuthArtifacts(url)
      const result = await invoke<SendResponse>('invoke_grpc', {
        args: {
          endpoint: appendQueryToUrl(url, auth.query),
          rpc_path: grpcSelectedRpc.value,
          proto_source: grpcProtoSource.value,
          proto_name: grpcProtoName.value || null,
          message_json: stripJsonComments(bodyRaw.value),
          metadata: buildSendHeaders(auth.headers),
          tls: false,
          interface_id: props.interfaceId ?? null,
          variables: Object.keys(envVarMap.value).length ? envVarMap.value : null,
        },
      })
      if (gen !== sendGeneration) return
      responseScrollTop.value = 0
      response.value = result
      responseBodyType.value = detectResponseBodyType(result.body ?? '')
      responseTab.value = 'body'
    } catch (e) {
      if (gen !== sendGeneration || isRequestCancelled(e)) return
      applySendError(e, Date.now() - grpcStarted)
    } finally {
      if (gen === sendGeneration) {
        sending.value = false
        activeRequestId.value = null
        emit('state-change')
      }
    }
    return
  }
  let formData: FormDataSendField[] | null = null
  if (bodyFormat.value === 'form-data') {
    try {
      formData = buildFormDataForSend()
    } catch (e) {
      showToast(invokeErrorMessage(e), 1800, 'warning')
      return
    }
  }
  const gen = ++sendGeneration
  const requestId = newRequestId()
  activeRequestId.value = requestId
  sending.value = true
  responseScrollTop.value = 0
  response.value = null
  responseTab.value = 'body'
  const started = Date.now()
  try {
    if (isSocket.value) {
      const wait = socketWait.value
      const result = await invoke<{
        bytes: number; hex: boolean; body: string; duration_ms: number; history_id: number
      }>('send_socket_request', {
        args: {
          protocol: protocol.value,
          url,
          body: applyEnvVars(bodyRaw.value, envVarMap.value),
          hex: socketHex.value,
          wait_reply: wait,
          request_id: requestId,
          interface_id: props.interfaceId ?? null,
          folder_id: Number(folderId.value) || null,
        },
      })
      if (gen !== sendGeneration) return
      response.value = {
        status: 0,
        status_text: t(wait ? 'socket.received' : 'socket.sent') + (wait && result.hex ? ' · HEX' : ''),
        socketBytes: result.bytes,
        headers: [],
        body: result.body,
        duration_ms: result.duration_ms,
        history_id: result.history_id,
      }
      responseBodyType.value = result.hex ? 'Text' : detectResponseBodyType(result.body)
      return
    }
    const auth = await resolveAuthArtifacts(url)
    if (gen !== sendGeneration) return
    authSignedHeaders.value = auth.headers
    const folderIdNum =
      folderId.value == null || folderId.value === '' ? null : Number(folderId.value)
    const result = await invoke<SendResponse>('send_http_request', {
      args: {
        method: method.value,
        url: appendQueryToUrl(url, auth.query),
        headers: buildSendHeaders(auth.headers),
        body: buildRequestBodyForSend(),
        form_data: formData,
        interface_id: props.interfaceId ?? null,
        folder_id:
          folderIdNum != null && Number.isFinite(folderIdNum) && folderIdNum !== 0
            ? folderIdNum
            : null,
        variables: Object.keys(envVarMap.value).length ? envVarMap.value : null,
        request_id: requestId,
      },
    })
    if (gen !== sendGeneration) return
    responseScrollTop.value = 0
    response.value = result
    responseBodyType.value = detectResponseBodyType(result.body ?? '')
    responseTab.value = 'body'
  } catch (e) {
    if (gen !== sendGeneration || isRequestCancelled(e)) return
    applySendError(e, Date.now() - started)
  } finally {
    if (gen === sendGeneration) {
      sending.value = false
      activeRequestId.value = null
      emit('state-change')
    }
  }
}

function exportTabState() {
  const liveScroll =
    responseTab.value === 'body'
      ? (responseBodyEditorRef.value?.getScrollTop() ?? responseScrollTop.value)
      : responseScrollTop.value
  responseScrollTop.value = liveScroll
  return {
    name: name.value,
    method: method.value,
    url: displayUrl.value,
    folderId: folderId.value,
    lastResponse: response.value,
    requestPaneTab: requestTab.value,
    responseScrollTop: liveScroll,
    detail: {
      ...buildDetail(),
      folder_id: folderId.value,
      protocol: protocol.value,
    },
  }
}

function snapshotFromState(state: ReturnType<typeof exportTabState>) {
  return JSON.stringify({
    name: state.name,
    method: state.method,
    url: state.url,
    detail: state.detail ?? null,
  })
}

const baselineSnapshot = ref('')

function getSnapshot() {
  return snapshotFromState(exportTabState())
}

function syncBaseline() {
  baselineSnapshot.value = getSnapshot()
}

function getBaseline() {
  return baselineSnapshot.value
}

function setBaseline(snapshot: string) {
  baselineSnapshot.value = snapshot
}

function isDirty() {
  if (!baselineSnapshot.value) return false
  return getSnapshot() !== baselineSnapshot.value
}

async function onSave(): Promise<boolean> {
  // Local folder ids are negative (next_local_id); 0 means project root.
  const folderIdNum =
    folderId.value == null || folderId.value === '' ? 0 : Number(folderId.value)
  if (!Number.isFinite(folderIdNum)) {
    showValidation(t('create.folderRequired'))
    return false
  }
  if (!name.value.trim()) {
    showValidation(t('create.nameRequired'))
    return false
  }
  if (saveUiTimer) {
    clearTimeout(saveUiTimer)
    saveUiTimer = null
  }
  saveUi.value = 'saving'
  try {
    // Keep exactly what was typed; never force a leading "/".
    // WS/UDP typically store host:port — prefixing "/" would break reopen/send.
    const saveUrl = urlForSave()

    let ok = false
    if (props.mode === 'create') {
      const row = await invoke<{ id: number }>('create_local_interface', {
        args: {
          workspace_id: props.workspaceId,
          project_id: props.projectId,
          folder_id: folderIdNum,
          name: name.value.trim(),
          method: method.value,
          url: saveUrl,
          status: props.initial?.status ?? 3,
          detail: buildDetail(),
        },
      })
      emit('saved', row.id)
      ok = true
    } else if (props.interfaceId != null) {
      await invoke('update_local_interface', {
        args: {
          id: props.interfaceId,
          workspace_id: props.workspaceId,
          project_id: props.projectId,
          folder_id: folderIdNum,
          name: name.value.trim(),
          method: method.value,
          url: saveUrl,
          status: props.initial?.status ?? 3,
          detail: buildDetail(),
        },
      })
      emit('saved', props.interfaceId)
      ok = true
    }
    if (ok) {
      saveUi.value = 'saved'
      saveUiTimer = setTimeout(() => {
        saveUi.value = 'idle'
        saveUiTimer = null
      }, 1400)
      return true
    }
    saveUi.value = 'idle'
    return false
  } catch (e) {
    saveUi.value = 'idle'
    alert(String(e))
    return false
  }
}

defineExpose({
  save: onSave,
  exportTabState,
  getSnapshot,
  getBaseline,
  syncBaseline,
  setBaseline,
  isDirty,
})

const editorReady = ref(false)
const trackDirty = ref(false)
let editorAlive = false

const contentSnapshot = computed(() => getSnapshot())

onMounted(async () => {
  document.addEventListener('selectionchange', onUrlSelectionChange)
  editorAlive = true
  baselineSnapshot.value = ''
  await Promise.all([loadFolders(), refreshEnvVars()])
  if (!editorAlive) return
  applyInitial(true)
  clampResponseHeight()
  await nextTick()
  if (!editorAlive) return
  emit('editor-ready')
  await nextTick()
  if (!editorAlive) return
  if (!baselineSnapshot.value) syncBaseline()
  trackDirty.value = true
  editorReady.value = true
})

onUnmounted(() => {
  if (sending.value) void onCancelSend(false)
  document.removeEventListener('selectionchange', onUrlSelectionChange)
  if (urlCaretFrame) cancelAnimationFrame(urlCaretFrame)
  stopUrlDragListeners()
  editorAlive = false
  trackDirty.value = false
  editorReady.value = false
  baselineSnapshot.value = ''
  hideUrlVarTip()
  urlUndo.dispose()
  if (paramTableRo) {
    paramTableRo.disconnect()
    paramTableRo = null
  }
  if (saveUiTimer) {
    clearTimeout(saveUiTimer)
    saveUiTimer = null
  }
  // Editor teardown (leave workspace/project) — not tab switches, which keep the same instance.
  void disposeAllWsTabs()
})

watch(
  () => wsMessages.value.length,
  () => {
    if (!isWs.value) return
    void nextTick(() => {
      const el = wsMessageListRef.value
      // Newest messages are at the top.
      if (el) el.scrollTop = 0
    })
  },
)

watch(
  () => [props.workspaceId, props.projectId, props.initial],
  async (next, prev) => {
    if (!editorAlive) return
    if (sending.value) void onCancelSend(false)
    trackDirty.value = false
    baselineSnapshot.value = ''
    const projectChanged =
      Array.isArray(prev) && (next[0] !== prev[0] || next[1] !== prev[1])
    // Project switch: wait for folders so the folder select stays consistent.
    // Same-project tab open/switch: apply form first, then refresh folder labels
    // (covers left-tree rename/create without delaying paint).
    if (projectChanged) {
      await loadFolders()
      if (!editorAlive) return
      applyInitial(true)
    } else {
      applyInitial(true)
      void loadFolders()
    }
    await nextTick()
    if (!editorAlive) return
    emit('editor-ready')
    await nextTick()
    if (!editorAlive) return
    if (!baselineSnapshot.value) syncBaseline()
    trackDirty.value = true
    editorReady.value = true
  },
)

watch(
  contentSnapshot,
  () => {
    if (editorReady.value && trackDirty.value) emit('state-change')
  },
  { flush: 'post' },
)
</script>

<style scoped>
.body-pane {
  flex: 1;
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow: hidden;
}

.body-pane > .param-table {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-gutter: stable;
  /* Open into the response split so the box bottom + handle don't read as two lines. */
  border-bottom: none;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
}

.body-pane > .param-table .param-table__row--head {
  position: sticky;
  top: 0;
  /* Above focused value overlay (z-index 41) so expand never covers the header. */
  z-index: 50;
}

/* Keep resize handles stuck with the sticky form-data header while scrolling. */
.body-pane > .param-table :deep(.param-table__resize-overlay) {
  position: sticky;
  top: 0;
  z-index: 51;
  margin-bottom: calc(-1 * var(--param-table-head-height, 40px));
}

.body-format-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-shrink: 0;
  min-height: 28px;
  position: relative;
  z-index: 2;
}

.body-format-row--grpc {
  padding-left: 10px;
}

.body-format-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  margin-right: 10px;
  border: 0;
  background: transparent;
  appearance: none;
  color: var(--color-text-secondary);
  padding: 0;
  height: 24px;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  transition: color 0.15s ease;
}

.body-format-action:hover {
  color: var(--color-interface-field-text);
}

.body-format-switch {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  height: 28px;
  padding: 2px;
  gap: 2px;
  box-sizing: border-box;
  border: 1px solid var(--color-interface-bar-border);
  border-radius: 4px;
  background: color-mix(in srgb, var(--color-interface-bar-border) 28%, transparent);
}

.body-format-switch__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  padding: 0 14px 1px;
  height: 100%;
  border-radius: 2px;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;
}

.body-format-switch__btn:hover:not(.body-format-switch__btn--active) {
  color: var(--color-interface-field-text);
  background: color-mix(in srgb, var(--color-interface-accent) 8%, transparent);
}

.body-format-switch__btn--active {
  background: var(--color-workspace-content);
  color: var(--color-interface-field-text);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.interface-response-type-switch {
  flex-shrink: 0;
  height: auto;
}

.interface-response-type-switch .body-format-switch__btn {
  padding: 3px 10px;
  height: auto;
  font-size: 12px;
  line-height: 1.2;
}

.body-none-hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.85;
}

.headers-pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
  min-width: 0;
}

.hidden-headers-toggle {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 2px;
  border: 0;
  background: color-mix(in srgb, var(--color-text-secondary) 12%, transparent);
  color: var(--color-text-secondary);
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  line-height: 1.2;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;
}

.hidden-headers-toggle:hover {
  color: var(--color-interface-field-text);
  background: color-mix(in srgb, var(--color-interface-accent) 14%, transparent);
}

.hidden-headers-toggle--open {
  color: var(--color-interface-accent);
  background: color-mix(in srgb, var(--color-interface-accent) 16%, transparent);
}

.hidden-headers-toggle svg {
  flex-shrink: 0;
}

.param-table__row--auto {
  background: transparent;
}

.param-table__auto-key,
.param-table__auto-value,
.param-table__auto-desc,
.param-table__auto-spacer {
  display: flex;
  align-items: center;
  min-width: 0;
  min-height: 34px;
  margin: 3px 6px;
  padding: 0 8px;
  font-size: 13px;
  color: var(--color-text-secondary);
  border-radius: 4px;
  box-sizing: border-box;
}

.param-table__auto-key {
  gap: 6px;
  color: var(--color-interface-field-text);
}

.param-table__auto-key > span:first-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.param-table__auto-info {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  margin-left: auto;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 10px;
  font-style: italic;
  font-family: Georgia, 'Times New Roman', serif;
  line-height: 1;
  opacity: 0.5;
  cursor: help;
}

.param-table__auto-value {
  color: var(--color-interface-field-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.param-table__auto-spacer {
  margin: 4px 0;
  padding: 0;
}

.param-table {
  --param-table-head-height: 40px;
  border: 1px solid var(--color-interface-bar-border);
  border-radius: var(--raw-editor-selection-radius);
  overflow: hidden;
  min-height: 0;
  max-width: 100%;
  min-width: 0;
  background: var(--color-workspace-content);
}

.param-table__row {
  display: grid;
  grid-template-columns: 40px 1fr 1fr 1.2fr 40px;
  align-items: center;
  min-height: 42px;
  border-bottom: 1px solid var(--color-interface-bar-border);
  background: var(--color-workspace-content);
  transition: background-color 0.12s ease;
}

.param-table--resizable-wrap {
  position: relative;
  max-width: 100%;
  min-width: 0;
}

.param-table--resizable-wrap .param-table__row {
  position: relative;
  z-index: 1;
}

/* Must beat `.param-table--resizable-wrap .param-table__row` (higher specificity),
 * otherwise later rows paint over the focused value overlay. */
.param-table--resizable-wrap .param-table__row:has(.param-table__value-shell:focus-within) {
  z-index: 40;
}

.param-table__row:last-child {
  border-bottom: 0;
}

.param-table__row:not(.param-table__row--head):hover {
  background: color-mix(in srgb, var(--color-text-secondary) 28%, var(--color-workspace-content));
}

.param-table__row--head {
  --param-table-head-height: 40px;
  height: var(--param-table-head-height);
  min-height: var(--param-table-head-height);
  background: var(--color-workspace-content);
  pointer-events: none;
  user-select: none;
}

.param-table__row--head .param-table__check {
  pointer-events: auto;
  margin: 0;
  height: 100%;
  align-self: stretch;
}

.param-table__head-cell,
.param-table__head-action {
  display: flex;
  align-items: center;
  min-width: 0;
  padding: 0 14px;
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.01em;
  color: var(--color-text-secondary);
  background: transparent;
  position: relative;
  overflow: hidden;
}

.param-table__head-action {
  padding: 0;
}

.param-table__row--off {
  opacity: 0.55;
}

.param-table__check {
  display: flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  height: 34px;
  margin: 3px 0;
  background: transparent;
  cursor: pointer;
}

.param-table__check input {
  appearance: none;
  -webkit-appearance: none;
  width: 15px;
  height: 15px;
  margin: 0;
  cursor: pointer;
  border: 1px solid color-mix(in srgb, var(--color-text-secondary) 65%, transparent);
  border-radius: var(--raw-editor-selection-radius);
  background-color: transparent;
  background-repeat: no-repeat;
  background-position: center;
  background-size: 11px 11px;
  box-sizing: border-box;
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.param-table__check input:checked {
  background-color: var(--color-primary);
  border-color: var(--color-primary);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='M3.2 8.2L6.4 11.4L12.8 4.4' stroke='%23fff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
}

.param-table__check input:indeterminate {
  background-color: var(--color-primary);
  border-color: var(--color-primary);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none'%3E%3Cpath d='M3.5 8H12.5' stroke='%23fff' stroke-width='2.4' stroke-linecap='round'/%3E%3C/svg%3E");
}

.param-table__check input:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--color-primary) 40%, transparent);
  outline-offset: 1px;
}

.param-table__combo {
  min-width: 0;
  height: 34px;
  margin: 3px 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  overflow: hidden;
  box-sizing: border-box;
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.param-table__row:not(.param-table__row--head):hover .param-table__combo {
  background: var(--color-workspace-inset);
}

.param-table__combo:focus-within {
  background: var(--color-workspace-inset);
  border-color: var(--color-primary);
}

.param-table__combo :deep(.combo-input),
.param-table__combo :deep(.combo-input__field) {
  height: 100%;
  min-height: 0;
  border-radius: 4px;
}

.param-table__combo :deep(.combo-input__field) {
  padding: 0 28px 0 10px;
  background: transparent;
}

.param-table__combo :deep(.combo-input__field:focus) {
  background: transparent;
}

.param-table__cell {
  min-width: 0;
  width: calc(100% - 12px);
  height: 34px;
  min-height: 34px;
  margin: 3px 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--color-interface-field-text);
  padding: 0 10px;
  font: inherit;
  font-size: 13px;
  outline: none;
  box-sizing: border-box;
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.param-table__row:not(.param-table__row--head):hover .param-table__cell {
  background: var(--color-workspace-inset);
}

.param-table__cell:focus {
  background: var(--color-workspace-inset);
  border-color: var(--color-primary);
}

.param-table__value {
  position: relative;
  min-width: 0;
  height: 100%;
  min-height: 42px;
  display: flex;
  /* Keep shell at margin-top (3px), matching absolute top when focused — avoid 1px jump from centering. */
  align-items: flex-start;
}

/* Params/Headers: table is not the scrollport — allow overlay to paint past the
 * table edge while focused. Form-data keeps overflow-y:auto (do not override). */
.interface-request-content > .param-table:has(.param-table__value-shell:focus-within),
.headers-pane .param-table:has(.param-table__value-shell:focus-within) {
  overflow: visible;
}

.param-table__cell--inner {
  flex: 1;
  min-width: 0;
  width: calc(100% - 12px);
}

.param-table__value-shell {
  flex: 1;
  min-width: 0;
  width: calc(100% - 12px);
  height: 34px;
  margin: 3px 6px;
  display: flex;
  align-items: stretch;
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: 4px;
}

/* Overlay expand — grows over following rows instead of stretching the row height. */
.param-table__value-shell:focus-within {
  position: absolute;
  left: 6px;
  top: 3px;
  z-index: 41;
  width: calc(100% - 12px);
  height: auto;
  min-height: 34px;
  max-height: 240px;
  margin: 0;
  border-color: var(--color-primary);
  background: var(--color-workspace-content);
  /* Light shadow — heavy blur was costly while scrolling a drag-resized overlay. */
  box-shadow: 0 2px 8px color-mix(in srgb, #000 16%, transparent);
  overflow: hidden;
  resize: both;
  contain: layout style;
}

.param-table__value-input {
  resize: none;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  border: none;
  width: 100%;
  height: 100%;
  margin: 0;
  /* 6+20+6 = 32 matches shell content box (34 - 2px border). */
  padding: 6px 10px;
  line-height: 20px;
  min-height: 0;
  box-sizing: border-box;
}

.param-table__value-shell:focus-within .param-table__value-input {
  border: none;
  background: transparent;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  text-overflow: clip;
  /* Keep the same padding/line-height as collapsed to prevent text jump. */
  padding: 6px 10px;
  line-height: 20px;
  overflow-x: hidden;
  overflow-y: hidden;
}

.param-table__type {
  display: flex;
  align-items: center;
  min-width: 0;
  height: 100%;
  min-height: 42px;
  padding: 0;
  box-sizing: border-box;
}

.param-table__type-select {
  flex: 1;
  min-width: 0;
  display: flex;
  width: calc(100% - 12px);
  height: 34px;
  margin: 3px 6px;
  border: 1px solid transparent;
  outline: none;
  border-radius: 4px;
  overflow: hidden;
  background: transparent;
  box-sizing: border-box;
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.param-table__row:not(.param-table__row--head):hover .param-table__type-select {
  background: var(--color-workspace-inset);
}

.param-table__type-select:focus-within {
  background: var(--color-workspace-inset);
  border-color: var(--color-primary);
}

.param-table__type-select :deep(.menu-select.compact.plain) {
  flex: 1;
  width: 100%;
  height: 100%;
  min-height: 0;
  border-radius: 4px;
  overflow: hidden;
}

.param-table__type-select :deep(.menu-select.compact.plain .menu-select__trigger) {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  max-height: none;
  border: none !important;
  outline: none;
  border-radius: 4px;
  background: transparent !important;
  box-shadow: none !important;
  padding: 0 4px 0 8px;
  gap: 2px;
  color: var(--color-interface-field-text);
}

.param-table__type-select :deep(.menu-select.compact.plain .menu-select__trigger:hover),
.param-table__type-select :deep(.menu-select.compact.plain.open .menu-select__trigger) {
  border: none !important;
  background: transparent !important;
  box-shadow: none !important;
}

.param-table__type-select :deep(.menu-select__label) {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 500;
}

.param-table__type-select :deep(.menu-select__chevron) {
  flex-shrink: 0;
  margin-left: 0;
}

.param-table__type-select :deep(.menu-select__chevron svg) {
  width: 12px;
  height: 12px;
}

.param-table__file {
  flex: 1;
  display: flex;
  align-items: center;
  min-width: 0;
  width: calc(100% - 12px);
  height: 34px;
  margin: 3px 6px;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 4px;
  cursor: pointer;
  overflow: hidden;
  box-sizing: border-box;
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.param-table__row:not(.param-table__row--head):hover .param-table__file {
  background: var(--color-workspace-inset);
}

.param-table__file:focus-within {
  background: var(--color-workspace-inset);
  border-color: var(--color-primary);
}

.param-table__file-input {
  display: none;
}

.param-table__file-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  color: var(--color-interface-placeholder);
}

.param-table__file-name.filled {
  color: var(--color-interface-field-text);
}

.param-table__cell::placeholder {
  color: var(--color-interface-placeholder);
  opacity: 1;
}

.param-table__actions {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  gap: 0;
  min-width: 0;
}

.param-table__actions .param-table__del {
  margin: 0;
}

.param-table__row:not(.param-table__row--head):hover :deep(.param-table__dict) {
  opacity: 1;
  pointer-events: auto;
}

.param-table__row:not(.param-table__row--head):hover :deep(.param-table__dict--matched) {
  color: var(--color-interface-accent, var(--color-primary));
  background: transparent;
}

.param-table__row:not(.param-table__row--head):hover :deep(.param-table__dict--matched:hover),
.param-table__row:not(.param-table__row--head):hover :deep(.param-table__dict--open) {
  background: color-mix(in srgb, var(--color-interface-accent, var(--color-primary)) 16%, transparent);
}

.param-table__del {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  width: 28px;
  height: 28px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  border-radius: var(--raw-editor-selection-radius);
  opacity: 0;
  pointer-events: none;
  position: relative;
  z-index: 2;
  /* Optical center: × glyph sits slightly low in most fonts */
  padding-bottom: 1px;
  transition:
    opacity 0.12s ease,
    color 0.12s ease,
    background-color 0.12s ease;
}

.param-table__row:not(.param-table__row--head):hover .param-table__del {
  opacity: 1;
  pointer-events: auto;
}

.param-table__del:hover:not(:disabled) {
  color: var(--color-danger);
  background: color-mix(in srgb, var(--color-danger) 16%, transparent);
}

.param-table__del:disabled {
  opacity: 0;
  cursor: not-allowed;
}

.param-table__row:not(.param-table__row--head):hover .param-table__del:disabled {
  opacity: 0.35;
  pointer-events: none;
}

</style>
