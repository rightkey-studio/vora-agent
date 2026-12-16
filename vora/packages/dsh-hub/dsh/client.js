// Generated from packages/dsh-hub/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-hub",
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    ;(function (module, exports, require) {
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf, __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: !0 });
}, __copyProps = (to, from, except, desc) => {
  if (from && typeof from == "object" || typeof from == "function")
    for (let key of __getOwnPropNames(from))
      !__hasOwnProp.call(to, key) && key !== except && __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: !0 }) : target,
  mod
)), __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: !0 }), mod);

// vora/packages/dsh-hub/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);

// vora/packages/dsh-hub/dsh/context-panel.js
var import_react = require("react");
function ContextPanel({ plugin, rpc, Select: Select2 }) {
  let [open, setOpen] = (0, import_react.useState)(!1), [context, setContext] = (0, import_react.useState)(null), [usage, setUsage] = (0, import_react.useState)(null), [error, setError] = (0, import_react.useState)(""), [view, setView] = (0, import_react.useState)("preview"), [date, setDate] = (0, import_react.useState)(""), [model, setModel] = (0, import_react.useState)(""), [callId, setCallId] = (0, import_react.useState)(""), [revision, reload] = (0, import_react.useState)(0);
  (0, import_react.useEffect)(() => {
    if (!open) return;
    let live = !0;
    return (async () => {
      try {
        let [c, u] = await Promise.all([rpc(plugin.contextRpc, "context/preview", {}), rpc(plugin.contextRpc, "context/usage", { ...date ? { date } : {}, ...model ? { model } : {}, ...callId && plugin.id === "dsh-call" ? { callId } : {} })]);
        live && (setContext(c), setUsage(u), setError(""));
      } catch (e) {
        live && setError(e.message);
      }
    })(), () => {
      live = !1;
    };
  }, [open, plugin.contextRpc, plugin.revision, date, model, callId, revision]);
  let snapshot = context?.[view], records = usage?.records ?? usage?.rows ?? [], models = [...new Set(records.map((r) => r.model).filter(Boolean))], calls = [...new Set(records.map((r) => r.callId).filter(Boolean))], block = (row) => (0, import_react.createElement)(
    "details",
    { key: row.id, className: "dshp-config-group" },
    (0, import_react.createElement)("summary", null, row.category, " \xB7 ", [...row.text ?? ""].length, " \u5B57", row.editable ? " \xB7 \u53EF\u7F16\u8F91" : " \xB7 \u53EA\u8BFB"),
    row.editOwner ? (0, import_react.createElement)("a", { href: "#dshp-plugin-" + row.editOwner }, "\u524D\u5F80\u4E2A\u4EBA\u52A9\u7406\u4FEE\u6539") : null,
    (0, import_react.createElement)("pre", { style: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 320, overflow: "auto", fontSize: 12 } }, row.text)
  ), select = (label, value, update, options2) => (0, import_react.createElement)("label", { className: "dshp-field", "data-inline": "true" }, (0, import_react.createElement)("span", { className: "dshp-field-label" }, label), (0, import_react.createElement)(Select2, { value: value || "__all__", ariaLabel: label, options: [{ value: "__all__", label: "\u5168\u90E8" }, ...options2.map((item) => ({ value: item, label: item }))], onValueChange: (item) => update(item === "__all__" ? "" : item) })), number = (value) => value == null ? "\u2014" : value.toLocaleString(), metrics = usage?.totals ? [["\u54CD\u5E94\u6B21\u6570", usage.requests], ["\u672A\u7F13\u5B58\u8F93\u5165", usage.totals.inputUncached], ["\u7F13\u5B58\u8F93\u5165", usage.totals.inputCached], ["\u8F93\u5165\u603B\u8BA1", usage.totals.inputTotal], ["\u8F93\u51FA Token", usage.totals.output]] : [["\u54CD\u5E94\u4E8B\u4EF6", usage?.responses], ["\u542B\u7528\u91CF\u4E8B\u4EF6", usage?.availableResponses]];
  return (0, import_react.createElement)(
    "details",
    { className: "dshp-config-group dshp-context-panel", "aria-label": plugin.name + "\u4E0A\u4E0B\u6587\u4E0E\u7528\u91CF", onToggle: (e) => setOpen(e.currentTarget.open) },
    (0, import_react.createElement)("summary", null, "\u4E0A\u4E0B\u6587\u4E0E\u7528\u91CF\u8BCA\u65AD"),
    open ? (0, import_react.createElement)(
      "div",
      { className: "dshp-context-body" },
      (0, import_react.createElement)("div", { className: "dshp-preview-controls" }, ...[["preview", "\u914D\u7F6E\u9884\u89C8"], ["sent", "\u6700\u8FD1\u53D1\u9001"], ["applied", "\u5DF2\u751F\u6548"]].map(([value, label]) => (0, import_react.createElement)("button", { key: value, type: "button", className: "dshp-btn dshp-btn-ghost dshp-btn-sm", "aria-pressed": view === value, onClick: () => setView(value) }, label)), (0, import_react.createElement)("button", { type: "button", className: "dshp-btn dshp-btn-ghost dshp-btn-sm", onClick: () => reload((r) => r + 1) }, "\u5237\u65B0")),
      error || context?.error ? (0, import_react.createElement)("p", { role: "alert" }, error || context.error) : null,
      context?.pending ? (0, import_react.createElement)("p", { role: "status", className: "dshp-note" }, "\u89C4\u5219\u5DF2\u4FDD\u5B58\uFF0C\u7B49\u5F85\u4E0B\u8F6E\u751F\u6548") : null,
      snapshot ? (0, import_react.createElement)("div", null, (0, import_react.createElement)("p", { className: "dshp-note" }, snapshot.at ? new Date(snapshot.at).toLocaleString() + " \xB7 " : "", "\u5171 ", number((snapshot.blocks ?? []).reduce((sum, row) => sum + [...row.text ?? ""].length, 0)), " \u5B57"), ...(snapshot.blocks ?? []).map(block)) : (0, import_react.createElement)("p", { className: "dshp-note" }, "\u6682\u65E0\u8BB0\u5F55"),
      (0, import_react.createElement)("label", { className: "dshp-field", "data-inline": "true" }, (0, import_react.createElement)("span", { className: "dshp-field-label" }, "\u65E5\u671F"), (0, import_react.createElement)("input", { type: "date", className: "dshp-input", value: date, onChange: (e) => setDate(e.target.value) })),
      select("\u6A21\u578B", model, setModel, [.../* @__PURE__ */ new Set([...models, ...model ? [model] : []])]),
      plugin.id === "dsh-call" ? select("\u901A\u8BDD", callId, setCallId, [.../* @__PURE__ */ new Set([...calls, ...callId ? [callId] : []])]) : null,
      usage ? (0, import_react.createElement)(
        "div",
        null,
        usage.error ? (0, import_react.createElement)("p", { role: "alert" }, usage.error) : null,
        (0, import_react.createElement)("dl", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", fontSize: 12, margin: "8px 0" } }, ...metrics.flatMap(([label, value]) => [(0, import_react.createElement)("dt", { key: label, style: { color: "var(--dsw-alias-label-secondary)" } }, label), (0, import_react.createElement)("dd", { key: label + "-value", style: { margin: 0, textAlign: "right", fontVariantNumeric: "tabular-nums" } }, number(value))])),
        (0, import_react.createElement)(
          "details",
          { className: "dshp-config-group" },
          (0, import_react.createElement)("summary", null, "\u9010\u6B21\u8BB0\u5F55"),
          (0, import_react.createElement)("pre", { style: { whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 280, overflow: "auto", fontSize: 12 } }, JSON.stringify(records, null, 2))
        )
      ) : null
    ) : null
  );
}

// vora/node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
var React4 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-primitive/dist/index.mjs
var React3 = __toESM(require("react"), 1), ReactDOM = __toESM(require("react-dom"), 1);

// vora/node_modules/@radix-ui/react-slot/dist/index.mjs
var React2 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-compose-refs/dist/index.mjs
var React = __toESM(require("react"), 1), __defProp2 = Object.defineProperty, __name = (target, value) => __defProp2(target, "name", { value, configurable: !0 });
function setRef(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name(setRef, "setRef");
function composeRefs(...refs) {
  return (node) => {
    let hasCleanup = !1, cleanups = refs.map((ref) => {
      let cleanup = setRef(ref, node);
      return !hasCleanup && typeof cleanup == "function" && (hasCleanup = !0), cleanup;
    });
    if (hasCleanup)
      return () => {
        for (let i = 0; i < cleanups.length; i++) {
          let cleanup = cleanups[i];
          typeof cleanup == "function" ? cleanup() : setRef(refs[i], null);
        }
      };
  };
}
__name(composeRefs, "composeRefs");
function useComposedRefs(...refs) {
  return React.useCallback(composeRefs(...refs), refs);
}
__name(useComposedRefs, "useComposedRefs");

// vora/node_modules/@radix-ui/react-slot/dist/index.mjs
var __defProp3 = Object.defineProperty, __name2 = (target, value) => __defProp3(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createSlot(ownerName) {
  let Slot22 = React2.forwardRef((props, forwardedRef) => {
    let { children, ...slotProps } = props, slottableElement = null, hasSlottable = !1, newChildren = [];
    isLazyComponent(children) && typeof use == "function" && (children = use(children._payload)), React2.Children.forEach(children, (maybeSlottable) => {
      if (isSlottable(maybeSlottable)) {
        hasSlottable = !0;
        let slottable = maybeSlottable, child = "child" in slottable.props ? slottable.props.child : slottable.props.children;
        isLazyComponent(child) && typeof use == "function" && (child = use(child._payload)), slottableElement = getSlottableElementFromSlottable(slottable, child), newChildren.push(slottableElement?.props?.children);
      } else
        newChildren.push(maybeSlottable);
    }), slottableElement ? slottableElement = React2.cloneElement(slottableElement, void 0, newChildren) : (
      // A `Slottable` was found but it didn't resolve to a single element (e.g.
      // it wrapped multiple elements, text, or a render-prop `child` that
      // wasn't an element). Don't fall back to treating the `Slottable` wrapper
      // itself as the slot target — throw a descriptive error below instead.
      !hasSlottable && React2.Children.count(children) === 1 && React2.isValidElement(children) && (slottableElement = children)
    );
    let slottableElementRef = slottableElement ? getElementRef(slottableElement) : void 0, composedRef = useComposedRefs(forwardedRef, slottableElementRef);
    if (!slottableElement) {
      if (children || children === 0)
        throw new Error(
          hasSlottable ? createSlottableError(ownerName) : createSlotError(ownerName)
        );
      return children;
    }
    let mergedProps = mergeProps(slotProps, slottableElement.props ?? {});
    return slottableElement.type !== React2.Fragment && (mergedProps.ref = forwardedRef ? composedRef : slottableElementRef), React2.cloneElement(slottableElement, mergedProps);
  });
  return Slot22.displayName = "".concat(ownerName, ".Slot"), Slot22;
}
__name2(createSlot, "createSlot");
var SLOTTABLE_IDENTIFIER = /* @__PURE__ */ Symbol.for("radix.slottable");
// @__NO_SIDE_EFFECTS__
function createSlottable(ownerName) {
  let Slottable2 = /* @__PURE__ */ __name2((props) => "child" in props ? props.children(props.child) : props.children, "Slottable");
  return Slottable2.displayName = "".concat(ownerName, ".Slottable"), Slottable2.__radixId = SLOTTABLE_IDENTIFIER, Slottable2;
}
__name2(createSlottable, "createSlottable");
var getSlottableElementFromSlottable = /* @__PURE__ */ __name2((slottable, child) => {
  if ("child" in slottable.props) {
    let child2 = slottable.props.child;
    return React2.isValidElement(child2) ? React2.cloneElement(child2, void 0, slottable.props.children(child2.props.children)) : null;
  }
  return React2.isValidElement(child) ? child : null;
}, "getSlottableElementFromSlottable");
function mergeProps(slotProps, childProps) {
  let overrideProps = { ...childProps };
  for (let propName in childProps) {
    let slotPropValue = slotProps[propName], childPropValue = childProps[propName];
    /^on[A-Z]/.test(propName) ? slotPropValue && childPropValue ? overrideProps[propName] = (...args) => {
      let result = childPropValue(...args);
      return slotPropValue(...args), result;
    } : slotPropValue && (overrideProps[propName] = slotPropValue) : propName === "style" ? overrideProps[propName] = { ...slotPropValue, ...childPropValue } : propName === "className" && (overrideProps[propName] = [slotPropValue, childPropValue].filter(Boolean).join(" "));
  }
  return { ...slotProps, ...overrideProps };
}
__name2(mergeProps, "mergeProps");
function getElementRef(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name2(getElementRef, "getElementRef");
function isSlottable(child) {
  return React2.isValidElement(child) && typeof child.type == "function" && "__radixId" in child.type && child.type.__radixId === SLOTTABLE_IDENTIFIER;
}
__name2(isSlottable, "isSlottable");
var REACT_LAZY_TYPE = /* @__PURE__ */ Symbol.for("react.lazy");
function isLazyComponent(element) {
  return element != null && typeof element == "object" && "$$typeof" in element && element.$$typeof === REACT_LAZY_TYPE && "_payload" in element && isPromiseLike(element._payload);
}
__name2(isLazyComponent, "isLazyComponent");
function isPromiseLike(value) {
  return typeof value == "object" && value !== null && "then" in value;
}
__name2(isPromiseLike, "isPromiseLike");
var createSlotError = /* @__PURE__ */ __name2((ownerName) => "".concat(ownerName, " failed to slot onto its children. Expected a single React element child or `Slottable`."), "createSlotError"), createSlottableError = /* @__PURE__ */ __name2((ownerName) => "".concat(ownerName, " failed to slot onto its `Slottable`. Expected `Slottable` to receive a single React element child."), "createSlottableError"), use = React2[" use ".trim().toString()];

// vora/node_modules/@radix-ui/react-primitive/dist/index.mjs
var import_jsx_runtime = require("react/jsx-runtime"), __defProp4 = Object.defineProperty, __name3 = (target, value) => __defProp4(target, "name", { value, configurable: !0 }), NODES = [
  "a",
  "button",
  "div",
  "form",
  "h2",
  "h3",
  "img",
  "input",
  "label",
  "li",
  "nav",
  "ol",
  "p",
  "select",
  "span",
  "svg",
  "ul"
], Primitive = NODES.reduce((primitive, node) => {
  let Slot4 = createSlot("Primitive.".concat(node)), Node2 = React3.forwardRef((props, forwardedRef) => {
    let { asChild, ...primitiveProps } = props, Comp = asChild ? Slot4 : node;
    return typeof window < "u" && (window[/* @__PURE__ */ Symbol.for("radix-ui")] = !0), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Comp, { ...primitiveProps, ref: forwardedRef });
  });
  return Node2.displayName = "Primitive.".concat(node), { ...primitive, [node]: Node2 };
}, {});
function dispatchDiscreteCustomEvent(target, event) {
  target && ReactDOM.flushSync(() => target.dispatchEvent(event));
}
__name3(dispatchDiscreteCustomEvent, "dispatchDiscreteCustomEvent");

// vora/node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
var import_jsx_runtime2 = require("react/jsx-runtime"), __defProp5 = Object.defineProperty, __name4 = (target, value) => __defProp5(target, "name", { value, configurable: !0 }), VISUALLY_HIDDEN_STYLES = Object.freeze({
  // See: https://github.com/twbs/bootstrap/blob/main/scss/mixins/_visually-hidden.scss
  position: "absolute",
  border: 0,
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  wordWrap: "normal"
}), VisuallyHidden = /* @__PURE__ */ React4.forwardRef(
  /* @__PURE__ */ __name4(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
      Primitive.span,
      {
        ...props,
        ref: forwardedRef,
        style: { ...VISUALLY_HIDDEN_STYLES, ...props.style }
      }
    );
  }, "VisuallyHidden")
), Root = VisuallyHidden;

// vora/node_modules/@radix-ui/react-context/dist/index.mjs
var React5 = __toESM(require("react"), 1), import_jsx_runtime3 = require("react/jsx-runtime"), __defProp6 = Object.defineProperty, __name5 = (target, value) => __defProp6(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createContext2(rootComponentName, defaultContext) {
  let Context = React5.createContext(defaultContext);
  Context.displayName = rootComponentName + "Context";
  let Provider2 = /* @__PURE__ */ __name5((props) => {
    let { children, ...context } = props, value = React5.useMemo(() => context, Object.values(context));
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Context.Provider, { value, children });
  }, "Provider");
  Provider2.displayName = rootComponentName + "Provider";
  function useContext22(consumerName, options2 = {}) {
    let { optional = !1 } = options2, context = React5.useContext(Context);
    if (context) return context;
    if (defaultContext !== void 0) return defaultContext;
    if (!optional)
      throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
  }
  return __name5(useContext22, "useContext"), [Provider2, useContext22];
}
__name5(createContext2, "createContext");
// @__NO_SIDE_EFFECTS__
function createContextScope(scopeName, createContextScopeDeps = []) {
  let defaultContexts = [];
  function createContext32(rootComponentName, defaultContext) {
    let BaseContext = React5.createContext(defaultContext);
    BaseContext.displayName = rootComponentName + "Context";
    let index2 = defaultContexts.length;
    defaultContexts = [...defaultContexts, defaultContext];
    let Provider2 = /* @__PURE__ */ __name5((props) => {
      let { scope, children, ...context } = props, Context = scope?.[scopeName]?.[index2] || BaseContext, value = React5.useMemo(() => context, Object.values(context));
      return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(Context.Provider, { value, children });
    }, "Provider");
    Provider2.displayName = rootComponentName + "Provider";
    function useContext22(consumerName, scope, options2 = {}) {
      let { optional = !1 } = options2, Context = scope?.[scopeName]?.[index2] || BaseContext, context = React5.useContext(Context);
      if (context) return context;
      if (defaultContext !== void 0) return defaultContext;
      if (!optional)
        throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
    }
    return __name5(useContext22, "useContext"), [Provider2, useContext22];
  }
  __name5(createContext32, "createContext");
  let createScope = /* @__PURE__ */ __name5(() => {
    let scopeContexts = defaultContexts.map((defaultContext) => React5.createContext(defaultContext));
    return /* @__PURE__ */ __name5(function(scope) {
      let contexts = scope?.[scopeName] || scopeContexts;
      return React5.useMemo(
        () => ({ ["__scope".concat(scopeName)]: { ...scope, [scopeName]: contexts } }),
        [scope, contexts]
      );
    }, "useScope");
  }, "createScope");
  return createScope.scopeName = scopeName, [createContext32, composeContextScopes(createScope, ...createContextScopeDeps)];
}
__name5(createContextScope, "createContextScope");
function composeContextScopes(...scopes) {
  let baseScope = scopes[0];
  if (scopes.length === 1) return baseScope;
  let createScope = /* @__PURE__ */ __name5(() => {
    let scopeHooks = scopes.map((createScope2) => ({
      useScope: createScope2(),
      scopeName: createScope2.scopeName
    }));
    return /* @__PURE__ */ __name5(function(overrideScopes) {
      let nextScopes = scopeHooks.reduce((nextScopes2, { useScope, scopeName }) => {
        let currentScope = useScope(overrideScopes)["__scope".concat(scopeName)];
        return { ...nextScopes2, ...currentScope };
      }, {});
      return React5.useMemo(() => ({ ["__scope".concat(baseScope.scopeName)]: nextScopes }), [nextScopes]);
    }, "useComposedScopes");
  }, "createScope");
  return createScope.scopeName = baseScope.scopeName, createScope;
}
__name5(composeContextScopes, "composeContextScopes");

// vora/node_modules/@radix-ui/react-collection/dist/index.mjs
var React6 = __toESM(require("react"), 1);
var import_jsx_runtime4 = require("react/jsx-runtime"), React22 = __toESM(require("react"), 1);
var import_jsx_runtime5 = require("react/jsx-runtime"), __defProp7 = Object.defineProperty, __name6 = (target, value) => __defProp7(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createCollection(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope4] = createContextScope(PROVIDER_NAME2), [CollectionProviderImpl, useCollectionContext] = createCollectionContext(
    PROVIDER_NAME2,
    { collectionRef: { current: null }, itemMap: /* @__PURE__ */ new Map() }
  ), CollectionProvider = /* @__PURE__ */ __name6((props) => {
    let { scope, children } = props, ref = React6.useRef(null), itemMap = React6.useRef(/* @__PURE__ */ new Map()).current;
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionProviderImpl, { scope, itemMap, collectionRef: ref, children });
  }, "CollectionProvider");
  CollectionProvider.displayName = PROVIDER_NAME2;
  let COLLECTION_SLOT_NAME = name + "CollectionSlot", CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME), CollectionSlot = React6.forwardRef(
    (props, forwardedRef) => {
      let { scope, children } = props, context = useCollectionContext(COLLECTION_SLOT_NAME, scope), composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionSlotImpl, { ref: composedRefs, children });
    }
  );
  CollectionSlot.displayName = COLLECTION_SLOT_NAME;
  let ITEM_SLOT_NAME = name + "CollectionItemSlot", ITEM_DATA_ATTR = "data-radix-collection-item", CollectionItemSlotImpl = createSlot(ITEM_SLOT_NAME), CollectionItemSlot = React6.forwardRef(
    (props, forwardedRef) => {
      let { scope, children, ...itemData } = props, ref = React6.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), context = useCollectionContext(ITEM_SLOT_NAME, scope);
      return React6.useEffect(() => (context.itemMap.set(ref, { ref, ...itemData }), () => {
        context.itemMap.delete(ref);
      })), /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: "", ref: composedRefs, children });
    }
  );
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;
  function useCollection4(scope) {
    let context = useCollectionContext(name + "CollectionConsumer", scope);
    return React6.useCallback(() => {
      let collectionNode = context.collectionRef.current;
      if (!collectionNode) return [];
      let orderedNodes = Array.from(collectionNode.querySelectorAll("[".concat(ITEM_DATA_ATTR, "]")));
      return Array.from(context.itemMap.values()).sort(
        (a, b) => orderedNodes.indexOf(a.ref.current) - orderedNodes.indexOf(b.ref.current)
      );
    }, [context.collectionRef, context.itemMap]);
  }
  return __name6(useCollection4, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection4,
    createCollectionScope4
  ];
}
__name6(createCollection, "createCollection");
var __instanciated = /* @__PURE__ */ new WeakMap(), OrderedDict = class _OrderedDict extends Map {
  static {
    __name6(this, "OrderedDict");
  }
  #keys;
  constructor(entries) {
    super(entries), this.#keys = [...super.keys()], __instanciated.set(this, !0);
  }
  set(key, value) {
    return __instanciated.get(this) && (this.has(key) ? this.#keys[this.#keys.indexOf(key)] = key : this.#keys.push(key)), super.set(key, value), this;
  }
  insert(index2, key, value) {
    let has = this.has(key), length = this.#keys.length, relativeIndex = toSafeInteger(index2), actualIndex = relativeIndex >= 0 ? relativeIndex : length + relativeIndex, safeIndex = actualIndex < 0 || actualIndex >= length ? -1 : actualIndex;
    if (safeIndex === this.size || has && safeIndex === this.size - 1 || safeIndex === -1)
      return this.set(key, value), this;
    let size4 = this.size + (has ? 0 : 1);
    relativeIndex < 0 && actualIndex++;
    let keys = [...this.#keys], nextValue, shouldSkip = !1;
    for (let i = actualIndex; i < size4; i++)
      if (actualIndex === i) {
        let nextKey = keys[i];
        keys[i] === key && (nextKey = keys[i + 1]), has && this.delete(key), nextValue = this.get(nextKey), this.set(key, value);
      } else {
        !shouldSkip && keys[i - 1] === key && (shouldSkip = !0);
        let currentKey = keys[shouldSkip ? i : i - 1], currentValue = nextValue;
        nextValue = this.get(currentKey), this.delete(currentKey), this.set(currentKey, currentValue);
      }
    return this;
  }
  with(index2, key, value) {
    let copy = new _OrderedDict(this);
    return copy.insert(index2, key, value), copy;
  }
  before(key) {
    let index2 = this.#keys.indexOf(key) - 1;
    if (!(index2 < 0))
      return this.entryAt(index2);
  }
  /**
   * Sets a new key-value pair at the position before the given key.
   */
  setBefore(key, newKey, value) {
    let index2 = this.#keys.indexOf(key);
    return index2 === -1 ? this : this.insert(index2, newKey, value);
  }
  after(key) {
    let index2 = this.#keys.indexOf(key);
    if (index2 = index2 === -1 || index2 === this.size - 1 ? -1 : index2 + 1, index2 !== -1)
      return this.entryAt(index2);
  }
  /**
   * Sets a new key-value pair at the position after the given key.
   */
  setAfter(key, newKey, value) {
    let index2 = this.#keys.indexOf(key);
    return index2 === -1 ? this : this.insert(index2 + 1, newKey, value);
  }
  first() {
    return this.entryAt(0);
  }
  last() {
    return this.entryAt(-1);
  }
  clear() {
    return this.#keys = [], super.clear();
  }
  delete(key) {
    let deleted = super.delete(key);
    return deleted && this.#keys.splice(this.#keys.indexOf(key), 1), deleted;
  }
  deleteAt(index2) {
    let key = this.keyAt(index2);
    return key !== void 0 ? this.delete(key) : !1;
  }
  at(index2) {
    let key = at(this.#keys, index2);
    if (key !== void 0)
      return this.get(key);
  }
  entryAt(index2) {
    let key = at(this.#keys, index2);
    if (key !== void 0)
      return [key, this.get(key)];
  }
  indexOf(key) {
    return this.#keys.indexOf(key);
  }
  keyAt(index2) {
    return at(this.#keys, index2);
  }
  from(key, offset4) {
    let index2 = this.indexOf(key);
    if (index2 === -1)
      return;
    let dest = index2 + offset4;
    return dest < 0 && (dest = 0), dest >= this.size && (dest = this.size - 1), this.at(dest);
  }
  keyFrom(key, offset4) {
    let index2 = this.indexOf(key);
    if (index2 === -1)
      return;
    let dest = index2 + offset4;
    return dest < 0 && (dest = 0), dest >= this.size && (dest = this.size - 1), this.keyAt(dest);
  }
  find(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return entry;
      index2++;
    }
  }
  findIndex(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return index2;
      index2++;
    }
    return -1;
  }
  filter(predicate, thisArg) {
    let entries = [], index2 = 0;
    for (let entry of this)
      Reflect.apply(predicate, thisArg, [entry, index2, this]) && entries.push(entry), index2++;
    return new _OrderedDict(entries);
  }
  map(callbackfn, thisArg) {
    let entries = [], index2 = 0;
    for (let entry of this)
      entries.push([entry[0], Reflect.apply(callbackfn, thisArg, [entry, index2, this])]), index2++;
    return new _OrderedDict(entries);
  }
  reduce(...args) {
    let [callbackfn, initialValue] = args, index2 = 0, accumulator = initialValue ?? this.at(0);
    for (let entry of this)
      index2 === 0 && args.length === 1 ? accumulator = entry : accumulator = Reflect.apply(callbackfn, this, [accumulator, entry, index2, this]), index2++;
    return accumulator;
  }
  reduceRight(...args) {
    let [callbackfn, initialValue] = args, accumulator = initialValue ?? this.at(-1);
    for (let index2 = this.size - 1; index2 >= 0; index2--) {
      let entry = this.at(index2);
      index2 === this.size - 1 && args.length === 1 ? accumulator = entry : accumulator = Reflect.apply(callbackfn, this, [accumulator, entry, index2, this]);
    }
    return accumulator;
  }
  toSorted(compareFn) {
    let entries = [...this.entries()].sort(compareFn);
    return new _OrderedDict(entries);
  }
  toReversed() {
    let reversed = new _OrderedDict();
    for (let index2 = this.size - 1; index2 >= 0; index2--) {
      let key = this.keyAt(index2), element = this.get(key);
      reversed.set(key, element);
    }
    return reversed;
  }
  toSpliced(...args) {
    let entries = [...this.entries()];
    return entries.splice(...args), new _OrderedDict(entries);
  }
  slice(start, end) {
    let result = new _OrderedDict(), stop = this.size - 1;
    if (start === void 0)
      return result;
    start < 0 && (start = start + this.size), end !== void 0 && end > 0 && (stop = end - 1);
    for (let index2 = start; index2 <= stop; index2++) {
      let key = this.keyAt(index2), element = this.get(key);
      result.set(key, element);
    }
    return result;
  }
  every(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (!Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return !1;
      index2++;
    }
    return !0;
  }
  some(predicate, thisArg) {
    let index2 = 0;
    for (let entry of this) {
      if (Reflect.apply(predicate, thisArg, [entry, index2, this]))
        return !0;
      index2++;
    }
    return !1;
  }
};
function at(array, index2) {
  if ("at" in Array.prototype)
    return Array.prototype.at.call(array, index2);
  let actualIndex = toSafeIndex(array, index2);
  return actualIndex === -1 ? void 0 : array[actualIndex];
}
__name6(at, "at");
function toSafeIndex(array, index2) {
  let length = array.length, relativeIndex = toSafeInteger(index2), actualIndex = relativeIndex >= 0 ? relativeIndex : length + relativeIndex;
  return actualIndex < 0 || actualIndex >= length ? -1 : actualIndex;
}
__name6(toSafeIndex, "toSafeIndex");
function toSafeInteger(number) {
  return number !== number || number === 0 ? 0 : Math.trunc(number);
}
__name6(toSafeInteger, "toSafeInteger");
// @__NO_SIDE_EFFECTS__
function createCollection2(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope4] = createContextScope(PROVIDER_NAME2), [CollectionContextProvider, useCollectionContext] = createCollectionContext(
    PROVIDER_NAME2,
    {
      collectionElement: null,
      collectionRef: { current: null },
      collectionRefObject: { current: null },
      itemMap: new OrderedDict(),
      setItemMap: /* @__PURE__ */ __name6(() => {
      }, "setItemMap")
    }
  ), CollectionProvider = /* @__PURE__ */ __name6(({ state, ...props }) => state ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionProviderImpl, { ...props, state }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionInit, { ...props }), "CollectionProvider");
  CollectionProvider.displayName = PROVIDER_NAME2;
  let CollectionInit = /* @__PURE__ */ __name6((props) => {
    let state = useInitCollection();
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionProviderImpl, { ...props, state });
  }, "CollectionInit");
  CollectionInit.displayName = PROVIDER_NAME2 + "Init";
  let CollectionProviderImpl = /* @__PURE__ */ __name6((props) => {
    let { scope, children, state } = props, ref = React22.useRef(null), [collectionElement, setCollectionElement] = React22.useState(
      null
    ), composeRefs2 = useComposedRefs(ref, setCollectionElement), [itemMap, setItemMap] = state;
    return React22.useEffect(() => {
      if (!collectionElement) return;
      let observer = getChildListObserver(() => {
      });
      return observer.observe(collectionElement, {
        childList: !0,
        subtree: !0
      }), () => {
        observer.disconnect();
      };
    }, [collectionElement]), /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      CollectionContextProvider,
      {
        scope,
        itemMap,
        setItemMap,
        collectionRef: composeRefs2,
        collectionRefObject: ref,
        collectionElement,
        children
      }
    );
  }, "CollectionProviderImpl");
  CollectionProviderImpl.displayName = PROVIDER_NAME2 + "Impl";
  let COLLECTION_SLOT_NAME = name + "CollectionSlot", CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME), CollectionSlot = React22.forwardRef(
    (props, forwardedRef) => {
      let { scope, children } = props, context = useCollectionContext(COLLECTION_SLOT_NAME, scope), composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
      return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionSlotImpl, { ref: composedRefs, children });
    }
  );
  CollectionSlot.displayName = COLLECTION_SLOT_NAME;
  let ITEM_SLOT_NAME = name + "CollectionItemSlot", ITEM_DATA_ATTR = "data-radix-collection-item", CollectionItemSlotImpl = createSlot(ITEM_SLOT_NAME), CollectionItemSlot = React22.forwardRef(
    (props, forwardedRef) => {
      let { scope, children, ...itemData } = props, ref = React22.useRef(null), [element, setElement] = React22.useState(null), composedRefs = useComposedRefs(forwardedRef, ref, setElement), context = useCollectionContext(ITEM_SLOT_NAME, scope), { setItemMap } = context, itemDataRef = React22.useRef(itemData);
      shallowEqual(itemDataRef.current, itemData) || (itemDataRef.current = itemData);
      let memoizedItemData = itemDataRef.current;
      return React22.useEffect(() => {
        let itemData2 = memoizedItemData;
        return setItemMap((map) => element ? map.has(element) ? map.set(element, { ...itemData2, element }).toSorted(sortByDocumentPosition) : (map.set(element, { ...itemData2, element }), map.toSorted(sortByDocumentPosition)) : map), () => {
          setItemMap((map) => !element || !map.has(element) ? map : (map.delete(element), new OrderedDict(map)));
        };
      }, [element, memoizedItemData, setItemMap]), /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: "", ref: composedRefs, children });
    }
  );
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;
  function useInitCollection() {
    return React22.useState(new OrderedDict());
  }
  __name6(useInitCollection, "useInitCollection");
  function useCollection4(scope) {
    let { itemMap } = useCollectionContext(name + "CollectionConsumer", scope);
    return itemMap;
  }
  return __name6(useCollection4, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    {
      createCollectionScope: createCollectionScope4,
      useCollection: useCollection4,
      useInitCollection
    }
  ];
}
__name6(createCollection2, "createCollection");
function shallowEqual(a, b) {
  if (a === b) return !0;
  if (typeof a != "object" || typeof b != "object" || a == null || b == null) return !1;
  let keysA = Object.keys(a), keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return !1;
  for (let key of keysA)
    if (!Object.prototype.hasOwnProperty.call(b, key) || a[key] !== b[key]) return !1;
  return !0;
}
__name6(shallowEqual, "shallowEqual");
function isElementPreceding(a, b) {
  return !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING);
}
__name6(isElementPreceding, "isElementPreceding");
function sortByDocumentPosition(a, b) {
  return !a[1].element || !b[1].element ? 0 : isElementPreceding(a[1].element, b[1].element) ? -1 : 1;
}
__name6(sortByDocumentPosition, "sortByDocumentPosition");
function getChildListObserver(callback) {
  return new MutationObserver((mutationsList) => {
    for (let mutation of mutationsList)
      if (mutation.type === "childList") {
        callback();
        return;
      }
  });
}
__name6(getChildListObserver, "getChildListObserver");

// vora/node_modules/@radix-ui/primitive/dist/index.mjs
var __defProp8 = Object.defineProperty, __name7 = (target, value) => __defProp8(target, "name", { value, configurable: !0 }), canUseDOM = !!(typeof window < "u" && window.document && window.document.createElement);
function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = !0 } = {}) {
  return /* @__PURE__ */ __name7(function(event) {
    if (originalEventHandler?.(event), checkForDefaultPrevented === !1 || !event || !event.defaultPrevented)
      return ourEventHandler?.(event);
  }, "handleEvent");
}
__name7(composeEventHandlers, "composeEventHandlers");
function getOwnerWindow(element) {
  if (!canUseDOM)
    throw new Error("Cannot access window outside of the DOM");
  return element?.ownerDocument?.defaultView ?? window;
}
__name7(getOwnerWindow, "getOwnerWindow");
function getOwnerDocument(element) {
  if (!canUseDOM)
    throw new Error("Cannot access document outside of the DOM");
  return element?.ownerDocument ?? document;
}
__name7(getOwnerDocument, "getOwnerDocument");
function getActiveElement(node, activeDescendant = !1) {
  let { activeElement } = getOwnerDocument(node);
  if (!activeElement?.nodeName)
    return null;
  if (isFrame(activeElement) && activeElement.contentDocument)
    return getActiveElement(activeElement.contentDocument.body, activeDescendant);
  if (activeDescendant) {
    let id = activeElement.getAttribute("aria-activedescendant");
    if (id) {
      let element = getOwnerDocument(activeElement).getElementById(id);
      if (element)
        return element;
    }
  }
  return activeElement;
}
__name7(getActiveElement, "getActiveElement");
function isFrame(element) {
  return element.tagName === "IFRAME";
}
__name7(isFrame, "isFrame");

// vora/node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React9 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// vora/node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React7 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React7.useLayoutEffect : () => {
};

// vora/node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React23 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var React8 = __toESM(require("react"), 1), __defProp9 = Object.defineProperty, __name8 = (target, value) => __defProp9(target, "name", { value, configurable: !0 }), useReactEffectEvent = React8[" useEffectEvent ".trim().toString()], useReactInsertionEffect = React8[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
  if (typeof useReactEffectEvent == "function")
    return useReactEffectEvent(callback);
  let ref = React8.useRef(() => {
    throw new Error("Cannot call an event handler while rendering.");
  });
  return typeof useReactInsertionEffect == "function" ? useReactInsertionEffect(() => {
    ref.current = callback;
  }) : useLayoutEffect2(() => {
    ref.current = callback;
  }), React8.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name8(useEffectEvent, "useEffectEvent");

// vora/node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp10 = Object.defineProperty, __name9 = (target, value) => __defProp10(target, "name", { value, configurable: !0 }), useInsertionEffect = React9[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({
  prop,
  defaultProp,
  onChange = /* @__PURE__ */ __name9(() => {
  }, "onChange"),
  caller
}) {
  let [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
    defaultProp,
    onChange
  }), isControlled = prop !== void 0, value = isControlled ? prop : uncontrolledProp;
  if (IS_DEVELOPMENT) {
    let isControlledRef = React9.useRef(prop !== void 0);
    React9.useEffect(() => {
      let wasControlled = isControlledRef.current;
      if (wasControlled !== isControlled) {
        let from = wasControlled ? "controlled" : "uncontrolled", to = isControlled ? "controlled" : "uncontrolled";
        console.warn(
          "".concat(caller, " is changing from ").concat(from, " to ").concat(to, ". Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.")
        );
      }
      isControlledRef.current = isControlled;
    }, [isControlled, caller]);
  }
  let setValue = React9.useCallback(
    (nextValue) => {
      if (isControlled) {
        let value2 = isFunction(nextValue) ? nextValue(prop) : nextValue;
        value2 !== prop && onChangeRef.current?.(value2);
      } else
        setUncontrolledProp(nextValue);
    },
    [isControlled, prop, setUncontrolledProp, onChangeRef]
  );
  return [value, setValue];
}
__name9(useControllableState, "useControllableState");
function useUncontrolledState({
  defaultProp,
  onChange
}) {
  let [value, setValue] = React9.useState(defaultProp), prevValueRef = React9.useRef(value), onChangeRef = React9.useRef(onChange);
  return useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]), React9.useEffect(() => {
    prevValueRef.current !== value && (onChangeRef.current?.(value), prevValueRef.current = value);
  }, [value, prevValueRef]), [value, setValue, onChangeRef];
}
__name9(useUncontrolledState, "useUncontrolledState");
function isFunction(value) {
  return typeof value == "function";
}
__name9(isFunction, "isFunction");
var SYNC_STATE = /* @__PURE__ */ Symbol("RADIX:SYNC_STATE");
function useControllableStateReducer(reducer, userArgs, initialArg, init) {
  let { prop: controlledState, defaultProp, onChange: onChangeProp, caller } = userArgs, isControlled = controlledState !== void 0, onChange = useEffectEvent(onChangeProp);
  if (IS_DEVELOPMENT) {
    let isControlledRef = React23.useRef(controlledState !== void 0);
    React23.useEffect(() => {
      let wasControlled = isControlledRef.current;
      if (wasControlled !== isControlled) {
        let from = wasControlled ? "controlled" : "uncontrolled", to = isControlled ? "controlled" : "uncontrolled";
        console.warn(
          "".concat(caller, " is changing from ").concat(from, " to ").concat(to, ". Components should not switch from controlled to uncontrolled (or vice versa). Decide between using a controlled or uncontrolled value for the lifetime of the component.")
        );
      }
      isControlledRef.current = isControlled;
    }, [isControlled, caller]);
  }
  let args = [{ ...initialArg, state: defaultProp }];
  init && args.push(init);
  let [internalState, dispatch] = React23.useReducer(
    (state2, action) => {
      if (action.type === SYNC_STATE)
        return { ...state2, state: action.state };
      let next = reducer(state2, action);
      return isControlled && !Object.is(next.state, state2.state) && onChange(next.state), next;
    },
    ...args
  ), uncontrolledState = internalState.state, prevValueRef = React23.useRef(uncontrolledState);
  React23.useEffect(() => {
    prevValueRef.current !== uncontrolledState && (prevValueRef.current = uncontrolledState, isControlled || onChange(uncontrolledState));
  }, [uncontrolledState, prevValueRef, isControlled]);
  let state = React23.useMemo(() => controlledState !== void 0 ? { ...internalState, state: controlledState } : internalState, [internalState, controlledState]);
  return React23.useEffect(() => {
    isControlled && !Object.is(controlledState, internalState.state) && dispatch({ type: SYNC_STATE, state: controlledState });
  }, [controlledState, internalState.state, isControlled]), [state, dispatch];
}
__name9(useControllableStateReducer, "useControllableStateReducer");

// vora/node_modules/@radix-ui/react-presence/dist/index.mjs
var React24 = __toESM(require("react"), 1);
var React10 = __toESM(require("react"), 1), __defProp11 = Object.defineProperty, __name10 = (target, value) => __defProp11(target, "name", { value, configurable: !0 });
function useStateMachine(initialState, machine) {
  return React10.useReducer((state, event) => machine[state][event] ?? state, initialState);
}
__name10(useStateMachine, "useStateMachine");
var Presence = /* @__PURE__ */ __name10((props) => {
  let { present, children } = props, presence = usePresence(present), child = typeof children == "function" ? children({ present: presence.isPresent }) : React24.Children.only(children), ref = useStableComposedRefs(presence.ref, getElementRef2(child));
  return typeof children == "function" || presence.isPresent ? React24.cloneElement(child, { ref }) : null;
}, "Presence");
function usePresence(present) {
  let [node, setNode] = React24.useState(), stylesRef = React24.useRef(null), prevPresentRef = React24.useRef(present), prevAnimationNameRef = React24.useRef("none"), mountAnimationNameRef = React24.useRef(void 0), initialState = present ? "mounted" : "unmounted", [state, send] = useStateMachine(initialState, {
    mounted: {
      UNMOUNT: "unmounted",
      ANIMATION_OUT: "unmountSuspended"
    },
    unmountSuspended: {
      MOUNT: "mounted",
      ANIMATION_END: "unmounted"
    },
    unmounted: {
      MOUNT: "mounted"
    }
  });
  return React24.useEffect(() => {
    state === "mounted" ? (prevAnimationNameRef.current = mountAnimationNameRef.current ?? getAnimationName(stylesRef.current), mountAnimationNameRef.current = void 0) : prevAnimationNameRef.current = "none";
  }, [state]), useLayoutEffect2(() => {
    let styles = stylesRef.current, wasPresent = prevPresentRef.current;
    if (wasPresent !== present) {
      let prevAnimationName = prevAnimationNameRef.current, currentAnimationName = getAnimationName(styles);
      present ? (mountAnimationNameRef.current = currentAnimationName, send("MOUNT")) : currentAnimationName === "none" || styles?.display === "none" ? send("UNMOUNT") : send(wasPresent && prevAnimationName !== currentAnimationName ? "ANIMATION_OUT" : "UNMOUNT"), prevPresentRef.current = present;
    }
  }, [present, send]), useLayoutEffect2(() => {
    if (node) {
      let timeoutId, ownerWindow = node.ownerDocument.defaultView ?? window, handleAnimationEnd = /* @__PURE__ */ __name10((event) => {
        let isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
        if (event.target === node && isCurrentAnimation && (send("ANIMATION_END"), !prevPresentRef.current)) {
          let currentFillMode = node.style.animationFillMode;
          node.style.animationFillMode = "forwards", timeoutId = ownerWindow.setTimeout(() => {
            node.style.animationFillMode === "forwards" && (node.style.animationFillMode = currentFillMode);
          });
        }
      }, "handleAnimationEnd"), handleAnimationStart = /* @__PURE__ */ __name10((event) => {
        event.target === node && (prevAnimationNameRef.current = getAnimationName(stylesRef.current));
      }, "handleAnimationStart");
      return node.addEventListener("animationstart", handleAnimationStart), node.addEventListener("animationcancel", handleAnimationEnd), node.addEventListener("animationend", handleAnimationEnd), () => {
        ownerWindow.clearTimeout(timeoutId), node.removeEventListener("animationstart", handleAnimationStart), node.removeEventListener("animationcancel", handleAnimationEnd), node.removeEventListener("animationend", handleAnimationEnd);
      };
    } else
      send("ANIMATION_END");
  }, [node, send]), {
    isPresent: ["mounted", "unmountSuspended"].includes(state),
    ref: React24.useCallback((node2) => {
      if (node2) {
        let styles = getComputedStyle(node2);
        stylesRef.current = styles, mountAnimationNameRef.current = getAnimationName(styles);
      } else
        stylesRef.current = null;
      setNode(node2);
    }, [])
  };
}
__name10(usePresence, "usePresence");
function setRef2(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name10(setRef2, "setRef");
function useStableComposedRefs(...refs) {
  let refsRef = React24.useRef(refs);
  return refsRef.current = refs, React24.useCallback((node) => {
    let currentRefs = refsRef.current, hasCleanup = !1, cleanups = currentRefs.map((ref) => {
      let cleanup = setRef2(ref, node);
      return !hasCleanup && typeof cleanup == "function" && (hasCleanup = !0), cleanup;
    });
    if (hasCleanup)
      return () => {
        for (let i = 0; i < cleanups.length; i++) {
          let cleanup = cleanups[i];
          typeof cleanup == "function" ? cleanup() : setRef2(currentRefs[i], null);
        }
      };
  }, []);
}
__name10(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
  return styles?.animationName || "none";
}
__name10(getAnimationName, "getAnimationName");
function getElementRef2(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name10(getElementRef2, "getElementRef");

// vora/node_modules/@radix-ui/react-id/dist/index.mjs
var React11 = __toESM(require("react"), 1);
var __defProp12 = Object.defineProperty, __name11 = (target, value) => __defProp12(target, "name", { value, configurable: !0 }), useReactId = React11[" useId ".trim().toString()] || (() => {
}), count = 0;
function useId(deterministicId) {
  let [id, setId] = React11.useState(useReactId());
  return useLayoutEffect2(() => {
    deterministicId || setId((reactId) => reactId ?? String(count++));
  }, [deterministicId]), deterministicId || (id ? "radix-".concat(id) : "");
}
__name11(useId, "useId");

// vora/node_modules/@radix-ui/react-direction/dist/index.mjs
var React12 = __toESM(require("react"), 1), import_jsx_runtime6 = require("react/jsx-runtime"), __defProp13 = Object.defineProperty, __name12 = (target, value) => __defProp13(target, "name", { value, configurable: !0 }), DirectionContext = React12.createContext(void 0);
function useDirection(localDir) {
  let globalDir = React12.useContext(DirectionContext);
  return localDir || globalDir || "ltr";
}
__name12(useDirection, "useDirection");

// vora/node_modules/@radix-ui/react-dialog/dist/index.mjs
var dist_exports = {};
__export(dist_exports, {
  Close: () => DialogClose,
  Content: () => DialogContent,
  Description: () => DialogDescription,
  Dialog: () => Dialog,
  DialogClose: () => DialogClose,
  DialogContent: () => DialogContent,
  DialogDescription: () => DialogDescription,
  DialogOverlay: () => DialogOverlay,
  DialogPortal: () => DialogPortal,
  DialogTitle: () => DialogTitle,
  DialogTrigger: () => DialogTrigger,
  Overlay: () => DialogOverlay,
  Portal: () => DialogPortal,
  Root: () => Dialog,
  Title: () => DialogTitle,
  Trigger: () => DialogTrigger,
  WarningProvider: () => WarningProvider,
  createDialogScope: () => createDialogScope
});
var React28 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React14 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React13 = __toESM(require("react"), 1), __defProp14 = Object.defineProperty, __name13 = (target, value) => __defProp14(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React13.useRef(callback);
  return React13.useEffect(() => {
    callbackRef.current = callback;
  }), React13.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name13(useCallbackRef, "useCallbackRef");

// vora/node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var import_jsx_runtime7 = require("react/jsx-runtime"), __defProp15 = Object.defineProperty, __name14 = (target, value) => __defProp15(target, "name", { value, configurable: !0 }), CONTEXT_UPDATE = "dismissableLayer.update", POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside", FOCUS_OUTSIDE = "dismissableLayer.focusOutside", originalBodyPointerEvents, DismissableLayerContext = React14.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set(),
  // Outside elements that belong to a layer's own dismiss affordance (eg, a
  // dialog overlay). Pressing them should dismiss the layer regardless of
  // whether or not they stop propagation.
  //
  // See https://github.com/radix-ui/primitives/issues/3346
  dismissableSurfaces: /* @__PURE__ */ new Set()
}), DismissableLayer = /* @__PURE__ */ React14.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name14(function(props, forwardedRef) {
    let {
      disableOutsidePointerEvents = !1,
      deferPointerDownOutside = !1,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      ...layerProps
    } = props, context = React14.useContext(DismissableLayerContext), [node, setNode] = React14.useState(null), ownerDocument = node?.ownerDocument ?? globalThis?.document, [, force] = React14.useState({}), composedRefs = useComposedRefs(forwardedRef, setNode), layers = Array.from(context.layers), [highestLayerWithOutsidePointerEventsDisabled] = [
      ...context.layersWithOutsidePointerEventsDisabled
    ].slice(-1), highestLayerWithOutsidePointerEventsDisabledIndex = highestLayerWithOutsidePointerEventsDisabled ? layers.indexOf(highestLayerWithOutsidePointerEventsDisabled) : -1, index2 = node ? layers.indexOf(node) : -1, isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0, isPointerEventsEnabled = index2 >= highestLayerWithOutsidePointerEventsDisabledIndex, isDeferredPointerDownOutsideRef = React14.useRef(!1), pointerDownOutside = usePointerDownOutside(
      (event) => {
        onPointerDownOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.();
      },
      {
        ownerDocument,
        deferPointerDownOutside,
        isDeferredPointerDownOutsideRef,
        dismissableSurfaces: context.dismissableSurfaces,
        shouldHandlePointerDownOutside: React14.useCallback(
          (target) => {
            if (!(target instanceof Node))
              return !1;
            let isPointerDownOnBranch = [...context.branches].some(
              (branch) => branch.contains(target)
            );
            return isPointerEventsEnabled && !isPointerDownOnBranch;
          },
          [context.branches, isPointerEventsEnabled]
        )
      }
    ), focusOutside = useFocusOutside((event) => {
      if (deferPointerDownOutside && isDeferredPointerDownOutsideRef.current)
        return;
      let target = event.target;
      [...context.branches].some((branch) => branch.contains(target)) || (onFocusOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.());
    }, ownerDocument), isHighestLayer = node ? index2 === layers.length - 1 : !1, handleKeyDown = useCallbackRef((event) => {
      event.key === "Escape" && (onEscapeKeyDown?.(event), !event.defaultPrevented && onDismiss && (event.preventDefault(), onDismiss()));
    });
    return React14.useEffect(() => {
      if (isHighestLayer)
        return ownerDocument.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: !0 });
    }, [ownerDocument, isHighestLayer, handleKeyDown]), React14.useEffect(() => {
      if (node)
        return disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.size === 0 && (originalBodyPointerEvents = ownerDocument.body.style.pointerEvents, ownerDocument.body.style.pointerEvents = "none"), context.layersWithOutsidePointerEventsDisabled.add(node)), context.layers.add(node), dispatchUpdate(), () => {
          disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.delete(node), context.layersWithOutsidePointerEventsDisabled.size === 0 && (ownerDocument.body.style.pointerEvents = originalBodyPointerEvents));
        };
    }, [node, ownerDocument, disableOutsidePointerEvents, context]), React14.useEffect(() => () => {
      node && (context.layers.delete(node), context.layersWithOutsidePointerEventsDisabled.delete(node), dispatchUpdate());
    }, [node, context]), React14.useEffect(() => {
      let handleUpdate = /* @__PURE__ */ __name14(() => force({}), "handleUpdate");
      return document.addEventListener(CONTEXT_UPDATE, handleUpdate), () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(
      Primitive.div,
      {
        ...layerProps,
        ref: composedRefs,
        style: {
          pointerEvents: isBodyPointerEventsDisabled ? isPointerEventsEnabled ? "auto" : "none" : void 0,
          ...props.style
        },
        onFocusCapture: composeEventHandlers(props.onFocusCapture, focusOutside.onFocusCapture),
        onBlurCapture: composeEventHandlers(props.onBlurCapture, focusOutside.onBlurCapture),
        onPointerDownCapture: composeEventHandlers(
          props.onPointerDownCapture,
          pointerDownOutside.onPointerDownCapture
        )
      }
    );
  }, "DismissableLayer")
);
function useDismissableLayerSurface() {
  let context = React14.useContext(DismissableLayerContext), [node, setNode] = React14.useState(null);
  return React14.useEffect(() => {
    if (node)
      return context.dismissableSurfaces.add(node), () => {
        context.dismissableSurfaces.delete(node);
      };
  }, [node, context.dismissableSurfaces]), setNode;
}
__name14(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = /* @__PURE__ */ __name14(() => !0, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
  let {
    ownerDocument = globalThis?.document,
    deferPointerDownOutside = !1,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside = IS_TRUE
  } = args, handlePointerDownOutside = useCallbackRef(onPointerDownOutside), isPointerInsideReactTreeRef = React14.useRef(!1), isPointerDownOutsideRef = React14.useRef(!1), interceptedOutsideInteractionEventsRef = React14.useRef(/* @__PURE__ */ new Map()), handleClickRef = React14.useRef(() => {
  });
  return React14.useEffect(() => {
    function resetOutsideInteraction() {
      isPointerDownOutsideRef.current = !1, isDeferredPointerDownOutsideRef.current = !1, interceptedOutsideInteractionEventsRef.current.clear();
    }
    __name14(resetOutsideInteraction, "resetOutsideInteraction");
    function isOutsideInteractionIntercepted() {
      return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
    }
    __name14(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
    function handleInteractionCapture(event) {
      if (!isPointerDownOutsideRef.current)
        return;
      let target = event.target;
      target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)) || interceptedOutsideInteractionEventsRef.current.set(event.type, !0), event.type === "click" && window.setTimeout(() => {
        isPointerDownOutsideRef.current && handleClickRef.current();
      }, 0);
    }
    __name14(handleInteractionCapture, "handleInteractionCapture");
    function handleInteractionBubble(event) {
      isPointerDownOutsideRef.current && interceptedOutsideInteractionEventsRef.current.set(event.type, !1);
    }
    __name14(handleInteractionBubble, "handleInteractionBubble");
    let handlePointerDown = /* @__PURE__ */ __name14((event) => {
      if (event.target && !isPointerInsideReactTreeRef.current) {
        let handleAndDispatchPointerDownOutsideEvent2 = function() {
          ownerDocument.removeEventListener("click", handleClickRef.current);
          let wasOutsideInteractionIntercepted = isOutsideInteractionIntercepted();
          resetOutsideInteraction(), wasOutsideInteractionIntercepted || handleAndDispatchCustomEvent(
            POINTER_DOWN_OUTSIDE,
            handlePointerDownOutside,
            eventDetail,
            { discrete: !0 }
          );
        };
        var handleAndDispatchPointerDownOutsideEvent = handleAndDispatchPointerDownOutsideEvent2;
        if (__name14(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent"), !shouldHandlePointerDownOutside(event.target)) {
          ownerDocument.removeEventListener("click", handleClickRef.current), resetOutsideInteraction(), isPointerInsideReactTreeRef.current = !1;
          return;
        }
        let eventDetail = { originalEvent: event };
        isPointerDownOutsideRef.current = !0, isDeferredPointerDownOutsideRef.current = deferPointerDownOutside && event.button === 0, interceptedOutsideInteractionEventsRef.current.clear(), !deferPointerDownOutside || event.button !== 0 ? handleAndDispatchPointerDownOutsideEvent2() : (ownerDocument.removeEventListener("click", handleClickRef.current), handleClickRef.current = handleAndDispatchPointerDownOutsideEvent2, ownerDocument.addEventListener("click", handleClickRef.current, { once: !0 }));
      } else
        ownerDocument.removeEventListener("click", handleClickRef.current), resetOutsideInteraction();
      isPointerInsideReactTreeRef.current = !1;
    }, "handlePointerDown"), outsideInteractionEvents = [
      "pointerup",
      "mousedown",
      "mouseup",
      "touchstart",
      "touchend",
      "click"
    ];
    for (let eventName of outsideInteractionEvents)
      ownerDocument.addEventListener(eventName, handleInteractionCapture, !0), ownerDocument.addEventListener(eventName, handleInteractionBubble);
    let timerId = window.setTimeout(() => {
      ownerDocument.addEventListener("pointerdown", handlePointerDown);
    }, 0);
    return () => {
      window.clearTimeout(timerId), ownerDocument.removeEventListener("pointerdown", handlePointerDown), ownerDocument.removeEventListener("click", handleClickRef.current);
      for (let eventName of outsideInteractionEvents)
        ownerDocument.removeEventListener(eventName, handleInteractionCapture, !0), ownerDocument.removeEventListener(eventName, handleInteractionBubble);
    };
  }, [
    ownerDocument,
    handlePointerDownOutside,
    deferPointerDownOutside,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside
  ]), {
    // ensures we check React component tree (not just DOM tree)
    onPointerDownCapture: /* @__PURE__ */ __name14(() => isPointerInsideReactTreeRef.current = !0, "onPointerDownCapture")
  };
}
__name14(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
  let handleFocusOutside = useCallbackRef(onFocusOutside), isFocusInsideReactTreeRef = React14.useRef(!1);
  return React14.useEffect(() => {
    let handleFocus = /* @__PURE__ */ __name14((event) => {
      event.target && !isFocusInsideReactTreeRef.current && handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, {
        discrete: !1
      });
    }, "handleFocus");
    return ownerDocument.addEventListener("focusin", handleFocus), () => ownerDocument.removeEventListener("focusin", handleFocus);
  }, [ownerDocument, handleFocusOutside]), {
    onFocusCapture: /* @__PURE__ */ __name14(() => isFocusInsideReactTreeRef.current = !0, "onFocusCapture"),
    onBlurCapture: /* @__PURE__ */ __name14(() => isFocusInsideReactTreeRef.current = !1, "onBlurCapture")
  };
}
__name14(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
  let event = new CustomEvent(CONTEXT_UPDATE);
  document.dispatchEvent(event);
}
__name14(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
  let target = detail.originalEvent.target, event = new CustomEvent(name, { bubbles: !1, cancelable: !0, detail });
  handler && target.addEventListener(name, handler, { once: !0 }), discrete ? dispatchDiscreteCustomEvent(target, event) : target.dispatchEvent(event);
}
__name14(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");

// vora/node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var React15 = __toESM(require("react"), 1);
var import_jsx_runtime8 = require("react/jsx-runtime"), __defProp16 = Object.defineProperty, __name15 = (target, value) => __defProp16(target, "name", { value, configurable: !0 }), AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount", AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount", EVENT_OPTIONS = { bubbles: !1, cancelable: !0 }, FocusScope = /* @__PURE__ */ React15.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let {
      loop = !1,
      trapped = !1,
      onMountAutoFocus: onMountAutoFocusProp,
      onUnmountAutoFocus: onUnmountAutoFocusProp,
      ...scopeProps
    } = props, [container, setContainer] = React15.useState(null), onMountAutoFocus = useCallbackRef(onMountAutoFocusProp), onUnmountAutoFocus = useCallbackRef(onUnmountAutoFocusProp), lastFocusedElementRef = React15.useRef(null), composedRefs = useComposedRefs(forwardedRef, setContainer), focusScope = React15.useRef({
      paused: !1,
      pause() {
        this.paused = !0;
      },
      resume() {
        this.paused = !1;
      }
    }).current;
    React15.useEffect(() => {
      if (trapped) {
        let handleFocusIn2 = function(event) {
          if (focusScope.paused || !container) return;
          let target = event.target;
          container.contains(target) ? lastFocusedElementRef.current = target : focus(lastFocusedElementRef.current, { select: !0 });
        }, handleFocusOut2 = function(event) {
          if (focusScope.paused || !container) return;
          let relatedTarget = event.relatedTarget;
          relatedTarget !== null && (container.contains(relatedTarget) || focus(lastFocusedElementRef.current, { select: !0 }));
        }, handleMutations2 = function(mutations) {
          if (document.activeElement === document.body)
            for (let mutation of mutations)
              mutation.removedNodes.length > 0 && focus(container);
        };
        var handleFocusIn = handleFocusIn2, handleFocusOut = handleFocusOut2, handleMutations = handleMutations2;
        __name15(handleFocusIn2, "handleFocusIn"), __name15(handleFocusOut2, "handleFocusOut"), __name15(handleMutations2, "handleMutations"), document.addEventListener("focusin", handleFocusIn2), document.addEventListener("focusout", handleFocusOut2);
        let mutationObserver = new MutationObserver(handleMutations2);
        return container && mutationObserver.observe(container, { childList: !0, subtree: !0 }), () => {
          document.removeEventListener("focusin", handleFocusIn2), document.removeEventListener("focusout", handleFocusOut2), mutationObserver.disconnect();
        };
      }
    }, [trapped, container, focusScope.paused]), React15.useEffect(() => {
      if (container) {
        focusScopesStack.add(focusScope);
        let previouslyFocusedElement = document.activeElement;
        if (!container.contains(previouslyFocusedElement)) {
          let mountEvent = new CustomEvent(AUTOFOCUS_ON_MOUNT, EVENT_OPTIONS);
          container.addEventListener(AUTOFOCUS_ON_MOUNT, onMountAutoFocus), container.dispatchEvent(mountEvent), mountEvent.defaultPrevented || (focusFirst(removeLinks(getTabbableCandidates(container)), { select: !0 }), document.activeElement === previouslyFocusedElement && focus(container));
        }
        return () => {
          container.removeEventListener(AUTOFOCUS_ON_MOUNT, onMountAutoFocus), setTimeout(() => {
            let unmountEvent = new CustomEvent(AUTOFOCUS_ON_UNMOUNT, EVENT_OPTIONS);
            container.addEventListener(AUTOFOCUS_ON_UNMOUNT, onUnmountAutoFocus), container.dispatchEvent(unmountEvent), unmountEvent.defaultPrevented || focus(previouslyFocusedElement ?? document.body, { select: !0 }), container.removeEventListener(AUTOFOCUS_ON_UNMOUNT, onUnmountAutoFocus), focusScopesStack.remove(focusScope);
          }, 0);
        };
      }
    }, [container, onMountAutoFocus, onUnmountAutoFocus, focusScope]);
    let handleKeyDown = React15.useCallback(
      (event) => {
        if (!loop && !trapped || focusScope.paused) return;
        let isTabKey = event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey, focusedElement = document.activeElement;
        if (isTabKey && focusedElement) {
          let container2 = event.currentTarget, [first, last] = getTabbableEdges(container2);
          first && last ? !event.shiftKey && focusedElement === last ? (event.preventDefault(), loop && focus(first, { select: !0 })) : event.shiftKey && focusedElement === first && (event.preventDefault(), loop && focus(last, { select: !0 })) : focusedElement === container2 && event.preventDefault();
        }
      },
      [loop, trapped, focusScope.paused]
    );
    return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Primitive.div, { tabIndex: -1, ...scopeProps, ref: composedRefs, onKeyDown: handleKeyDown });
  }, "FocusScope")
);
function focusFirst(candidates, { select = !1 } = {}) {
  let previouslyFocusedElement = document.activeElement;
  for (let candidate of candidates)
    if (focus(candidate, { select }), document.activeElement !== previouslyFocusedElement) return;
}
__name15(focusFirst, "focusFirst");
function getTabbableEdges(container) {
  let candidates = getTabbableCandidates(container), first = findVisible(candidates, container), last = findVisible(candidates.reverse(), container);
  return [first, last];
}
__name15(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
  let nodes = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name15((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes.push(walker.currentNode);
  return nodes;
}
__name15(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
  let canUseCheckVisibility = typeof container.checkVisibility == "function" && container.checkVisibility({ checkVisibilityCSS: !0 });
  for (let element of elements)
    if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: !0 }) : isHidden(element, { upTo: container })))
      return element;
}
__name15(findVisible, "findVisible");
function isHidden(node, { upTo }) {
  if (getComputedStyle(node).visibility === "hidden") return !0;
  for (; node; ) {
    if (upTo !== void 0 && node === upTo) return !1;
    if (getComputedStyle(node).display === "none") return !0;
    node = node.parentElement;
  }
  return !1;
}
__name15(isHidden, "isHidden");
function isSelectableInput(element) {
  return element instanceof HTMLInputElement && "select" in element;
}
__name15(isSelectableInput, "isSelectableInput");
function focus(element, { select = !1 } = {}) {
  if (element && element.focus) {
    let previouslyFocusedElement = document.activeElement;
    element.focus({ preventScroll: !0 }), element !== previouslyFocusedElement && isSelectableInput(element) && select && element.select();
  }
}
__name15(focus, "focus");
var focusScopesStack = createFocusScopesStack();
function createFocusScopesStack() {
  let stack = [];
  return {
    add(focusScope) {
      let activeFocusScope = stack[0];
      focusScope !== activeFocusScope && activeFocusScope?.pause(), stack = arrayRemove(stack, focusScope), stack.unshift(focusScope);
    },
    remove(focusScope) {
      stack = arrayRemove(stack, focusScope), stack[0]?.resume();
    }
  };
}
__name15(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
  let updatedArray = [...array], index2 = updatedArray.indexOf(item);
  return index2 !== -1 && updatedArray.splice(index2, 1), updatedArray;
}
__name15(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name15(removeLinks, "removeLinks");

// vora/node_modules/@radix-ui/react-portal/dist/index.mjs
var React16 = __toESM(require("react"), 1), ReactDOM2 = __toESM(require("react-dom"), 1);
var import_jsx_runtime9 = require("react/jsx-runtime"), __defProp17 = Object.defineProperty, __name16 = (target, value) => __defProp17(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React16.forwardRef(
  /* @__PURE__ */ __name16(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React16.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM2.createPortal(/* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// vora/node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var React17 = __toESM(require("react"), 1), __defProp18 = Object.defineProperty, __name17 = (target, value) => __defProp18(target, "name", { value, configurable: !0 }), count2 = 0, guards = null;
function FocusGuards(props) {
  return useFocusGuards(), props.children;
}
__name17(FocusGuards, "FocusGuards");
function useFocusGuards() {
  React17.useEffect(() => {
    guards || (guards = { start: createFocusGuard(), end: createFocusGuard() });
    let { start, end } = guards;
    return document.body.firstElementChild !== start && document.body.insertAdjacentElement("afterbegin", start), document.body.lastElementChild !== end && document.body.insertAdjacentElement("beforeend", end), count2++, () => {
      count2 === 1 && (guards?.start.remove(), guards?.end.remove(), guards = null), count2 = Math.max(0, count2 - 1);
    };
  }, []);
}
__name17(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
  let element = document.createElement("span");
  return element.setAttribute("data-radix-focus-guard", ""), element.tabIndex = 0, element.style.outline = "none", element.style.opacity = "0", element.style.position = "fixed", element.style.pointerEvents = "none", element;
}
__name17(createFocusGuard, "createFocusGuard");

// vora/node_modules/tslib/tslib.es6.mjs
var __assign = function() {
  return __assign = Object.assign || function(t) {
    for (var s, i = 1, n = arguments.length; i < n; i++) {
      s = arguments[i];
      for (var p in s) Object.prototype.hasOwnProperty.call(s, p) && (t[p] = s[p]);
    }
    return t;
  }, __assign.apply(this, arguments);
};
function __rest(s, e) {
  var t = {};
  for (var p in s) Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0 && (t[p] = s[p]);
  if (s != null && typeof Object.getOwnPropertySymbols == "function")
    for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++)
      e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]) && (t[p[i]] = s[p[i]]);
  return t;
}
function __spreadArray(to, from, pack) {
  if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++)
    (ar || !(i in from)) && (ar || (ar = Array.prototype.slice.call(from, 0, i)), ar[i] = from[i]);
  return to.concat(ar || Array.prototype.slice.call(from));
}

// vora/node_modules/react-remove-scroll/dist/es2015/Combination.js
var React27 = __toESM(require("react"));

// vora/node_modules/react-remove-scroll/dist/es2015/UI.js
var React20 = __toESM(require("react"));

// vora/node_modules/react-remove-scroll-bar/dist/es2015/constants.js
var zeroRightClassName = "right-scroll-bar-position", fullWidthClassName = "width-before-scroll-bar", noScrollbarsClassName = "with-scroll-bars-hidden", removedBarSizeVariable = "--removed-body-scroll-bar-size";

// vora/node_modules/use-callback-ref/dist/es2015/assignRef.js
function assignRef(ref, value) {
  return typeof ref == "function" ? ref(value) : ref && (ref.current = value), ref;
}

// vora/node_modules/use-callback-ref/dist/es2015/useRef.js
var import_react2 = require("react");
function useCallbackRef2(initialValue, callback) {
  var ref = (0, import_react2.useState)(function() {
    return {
      // value
      value: initialValue,
      // last callback
      callback,
      // "memoized" public interface
      facade: {
        get current() {
          return ref.value;
        },
        set current(value) {
          var last = ref.value;
          last !== value && (ref.value = value, ref.callback(value, last));
        }
      }
    };
  })[0];
  return ref.callback = callback, ref.facade;
}

// vora/node_modules/use-callback-ref/dist/es2015/useMergeRef.js
var React18 = __toESM(require("react"));
var useIsomorphicLayoutEffect = typeof window < "u" ? React18.useLayoutEffect : React18.useEffect, currentValues = /* @__PURE__ */ new WeakMap();
function useMergeRefs(refs, defaultValue) {
  var callbackRef = useCallbackRef2(defaultValue || null, function(newValue) {
    return refs.forEach(function(ref) {
      return assignRef(ref, newValue);
    });
  });
  return useIsomorphicLayoutEffect(function() {
    var oldValue = currentValues.get(callbackRef);
    if (oldValue) {
      var prevRefs_1 = new Set(oldValue), nextRefs_1 = new Set(refs), current_1 = callbackRef.current;
      prevRefs_1.forEach(function(ref) {
        nextRefs_1.has(ref) || assignRef(ref, null);
      }), nextRefs_1.forEach(function(ref) {
        prevRefs_1.has(ref) || assignRef(ref, current_1);
      });
    }
    currentValues.set(callbackRef, refs);
  }, [refs]), callbackRef;
}

// vora/node_modules/use-sidecar/dist/es2015/medium.js
function ItoI(a) {
  return a;
}
function innerCreateMedium(defaults, middleware) {
  middleware === void 0 && (middleware = ItoI);
  var buffer = [], assigned = !1, medium = {
    read: function() {
      if (assigned)
        throw new Error("Sidecar: could not `read` from an `assigned` medium. `read` could be used only with `useMedium`.");
      return buffer.length ? buffer[buffer.length - 1] : defaults;
    },
    useMedium: function(data) {
      var item = middleware(data, assigned);
      return buffer.push(item), function() {
        buffer = buffer.filter(function(x) {
          return x !== item;
        });
      };
    },
    assignSyncMedium: function(cb) {
      for (assigned = !0; buffer.length; ) {
        var cbs = buffer;
        buffer = [], cbs.forEach(cb);
      }
      buffer = {
        push: function(x) {
          return cb(x);
        },
        filter: function() {
          return buffer;
        }
      };
    },
    assignMedium: function(cb) {
      assigned = !0;
      var pendingQueue = [];
      if (buffer.length) {
        var cbs = buffer;
        buffer = [], cbs.forEach(cb), pendingQueue = buffer;
      }
      var executeQueue = function() {
        var cbs2 = pendingQueue;
        pendingQueue = [], cbs2.forEach(cb);
      }, cycle = function() {
        return Promise.resolve().then(executeQueue);
      };
      cycle(), buffer = {
        push: function(x) {
          pendingQueue.push(x), cycle();
        },
        filter: function(filter) {
          return pendingQueue = pendingQueue.filter(filter), buffer;
        }
      };
    }
  };
  return medium;
}
function createSidecarMedium(options2) {
  options2 === void 0 && (options2 = {});
  var medium = innerCreateMedium(null);
  return medium.options = __assign({ async: !0, ssr: !1 }, options2), medium;
}

// vora/node_modules/use-sidecar/dist/es2015/exports.js
var React19 = __toESM(require("react")), SideCar = function(_a) {
  var sideCar = _a.sideCar, rest = __rest(_a, ["sideCar"]);
  if (!sideCar)
    throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var Target = sideCar.read();
  if (!Target)
    throw new Error("Sidecar medium not found");
  return React19.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = !0;
function exportSidecar(medium, exported) {
  return medium.useMedium(exported), SideCar;
}

// vora/node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// vora/node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {
}, RemoveScroll = React20.forwardRef(function(props, parentRef) {
  var ref = React20.useRef(null), _a = React20.useState({
    onScrollCapture: nothing,
    onWheelCapture: nothing,
    onTouchMoveCapture: nothing
  }), callbacks = _a[0], setCallbacks = _a[1], forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, ["forwardProps", "children", "className", "removeScrollBar", "enabled", "shards", "sideCar", "noRelative", "noIsolation", "inert", "allowPinchZoom", "as", "gapMode"]), SideCar2 = sideCar, containerRef = useMergeRefs([ref, parentRef]), containerProps = __assign(__assign({}, rest), callbacks);
  return React20.createElement(
    React20.Fragment,
    null,
    enabled && React20.createElement(SideCar2, { sideCar: effectCar, removeScrollBar, shards, noRelative, noIsolation, inert, setCallbacks, allowPinchZoom: !!allowPinchZoom, lockRef: ref, gapMode }),
    forwardProps ? React20.cloneElement(React20.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : React20.createElement(Container, __assign({}, containerProps, { className, ref: containerRef }), children)
  );
});
RemoveScroll.defaultProps = {
  enabled: !0,
  removeScrollBar: !0,
  inert: !1
};
RemoveScroll.classNames = {
  fullWidth: fullWidthClassName,
  zeroRight: zeroRightClassName
};

// vora/node_modules/react-remove-scroll/dist/es2015/SideEffect.js
var React26 = __toESM(require("react"));

// vora/node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React25 = __toESM(require("react"));

// vora/node_modules/react-style-singleton/dist/es2015/hook.js
var React21 = __toESM(require("react"));

// vora/node_modules/get-nonce/dist/es2015/index.js
var currentNonce;
var getNonce = function() {
  if (currentNonce)
    return currentNonce;
  if (typeof __webpack_nonce__ < "u")
    return __webpack_nonce__;
};

// vora/node_modules/react-style-singleton/dist/es2015/singleton.js
function makeStyleTag() {
  if (!document)
    return null;
  var tag = document.createElement("style");
  tag.type = "text/css";
  var nonce = getNonce();
  return nonce && tag.setAttribute("nonce", nonce), tag;
}
function injectStyles(tag, css) {
  tag.styleSheet ? tag.styleSheet.cssText = css : tag.appendChild(document.createTextNode(css));
}
function insertStyleTag(tag) {
  var head = document.head || document.getElementsByTagName("head")[0];
  head.appendChild(tag);
}
var stylesheetSingleton = function() {
  var counter = 0, stylesheet = null;
  return {
    add: function(style) {
      counter == 0 && (stylesheet = makeStyleTag()) && (injectStyles(stylesheet, style), insertStyleTag(stylesheet)), counter++;
    },
    remove: function() {
      counter--, !counter && stylesheet && (stylesheet.parentNode && stylesheet.parentNode.removeChild(stylesheet), stylesheet = null);
    }
  };
};

// vora/node_modules/react-style-singleton/dist/es2015/hook.js
var styleHookSingleton = function() {
  var sheet = stylesheetSingleton();
  return function(styles, isDynamic) {
    React21.useEffect(function() {
      return sheet.add(styles), function() {
        sheet.remove();
      };
    }, [styles && isDynamic]);
  };
};

// vora/node_modules/react-style-singleton/dist/es2015/component.js
var styleSingleton = function() {
  var useStyle = styleHookSingleton(), Sheet = function(_a) {
    var styles = _a.styles, dynamic = _a.dynamic;
    return useStyle(styles, dynamic), null;
  };
  return Sheet;
};

// vora/node_modules/react-remove-scroll-bar/dist/es2015/utils.js
var zeroGap = {
  left: 0,
  top: 0,
  right: 0,
  gap: 0
}, parse = function(x) {
  return parseInt(x || "", 10) || 0;
}, getOffset = function(gapMode) {
  var cs = window.getComputedStyle(document.body), left = cs[gapMode === "padding" ? "paddingLeft" : "marginLeft"], top = cs[gapMode === "padding" ? "paddingTop" : "marginTop"], right = cs[gapMode === "padding" ? "paddingRight" : "marginRight"];
  return [parse(left), parse(top), parse(right)];
}, getGapWidth = function(gapMode) {
  if (gapMode === void 0 && (gapMode = "margin"), typeof window > "u")
    return zeroGap;
  var offsets = getOffset(gapMode), documentWidth = document.documentElement.clientWidth, windowWidth = window.innerWidth;
  return {
    left: offsets[0],
    top: offsets[1],
    right: offsets[2],
    gap: Math.max(0, windowWidth - documentWidth + offsets[2] - offsets[0])
  };
};

// vora/node_modules/react-remove-scroll-bar/dist/es2015/component.js
var Style = styleSingleton(), lockAttribute = "data-scroll-locked", getStyles = function(_a, allowRelative, gapMode, important) {
  var left = _a.left, top = _a.top, right = _a.right, gap = _a.gap;
  return gapMode === void 0 && (gapMode = "margin"), "\n  .".concat(noScrollbarsClassName, " {\n   overflow: hidden ").concat(important, ";\n   padding-right: ").concat(gap, "px ").concat(important, ";\n  }\n  body[").concat(lockAttribute, "] {\n    overflow: hidden ").concat(important, ";\n    overscroll-behavior: contain;\n    ").concat([
    allowRelative && "position: relative ".concat(important, ";"),
    gapMode === "margin" && "\n    padding-left: ".concat(left, "px;\n    padding-top: ").concat(top, "px;\n    padding-right: ").concat(right, "px;\n    margin-left:0;\n    margin-top:0;\n    margin-right: ").concat(gap, "px ").concat(important, ";\n    "),
    gapMode === "padding" && "padding-right: ".concat(gap, "px ").concat(important, ";")
  ].filter(Boolean).join(""), "\n  }\n  \n  .").concat(zeroRightClassName, " {\n    right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " {\n    margin-right: ").concat(gap, "px ").concat(important, ";\n  }\n  \n  .").concat(zeroRightClassName, " .").concat(zeroRightClassName, " {\n    right: 0 ").concat(important, ";\n  }\n  \n  .").concat(fullWidthClassName, " .").concat(fullWidthClassName, " {\n    margin-right: 0 ").concat(important, ";\n  }\n  \n  body[").concat(lockAttribute, "] {\n    ").concat(removedBarSizeVariable, ": ").concat(gap, "px;\n  }\n");
}, getCurrentUseCounter = function() {
  var counter = parseInt(document.body.getAttribute(lockAttribute) || "0", 10);
  return isFinite(counter) ? counter : 0;
}, useLockAttribute = function() {
  React25.useEffect(function() {
    return document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString()), function() {
      var newCounter = getCurrentUseCounter() - 1;
      newCounter <= 0 ? document.body.removeAttribute(lockAttribute) : document.body.setAttribute(lockAttribute, newCounter.toString());
    };
  }, []);
}, RemoveScrollBar = function(_a) {
  var noRelative = _a.noRelative, noImportant = _a.noImportant, _b = _a.gapMode, gapMode = _b === void 0 ? "margin" : _b;
  useLockAttribute();
  var gap = React25.useMemo(function() {
    return getGapWidth(gapMode);
  }, [gapMode]);
  return React25.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, noImportant ? "" : "!important") });
};

// vora/node_modules/react-remove-scroll/dist/es2015/aggresiveCapture.js
var passiveSupported = !1;
if (typeof window < "u")
  try {
    options = Object.defineProperty({}, "passive", {
      get: function() {
        return passiveSupported = !0, !0;
      }
    }), window.addEventListener("test", options, options), window.removeEventListener("test", options, options);
  } catch {
    passiveSupported = !1;
  }
var options, nonPassive = passiveSupported ? { passive: !1 } : !1;

// vora/node_modules/react-remove-scroll/dist/es2015/handleScroll.js
var alwaysContainsScroll = function(node) {
  return node.tagName === "TEXTAREA";
}, elementCanBeScrolled = function(node, overflow) {
  if (!(node instanceof Element))
    return !1;
  var styles = window.getComputedStyle(node);
  return (
    // not-not-scrollable
    styles[overflow] !== "hidden" && // contains scroll inside self
    !(styles.overflowY === styles.overflowX && !alwaysContainsScroll(node) && styles[overflow] === "visible")
  );
}, elementCouldBeVScrolled = function(node) {
  return elementCanBeScrolled(node, "overflowY");
}, elementCouldBeHScrolled = function(node) {
  return elementCanBeScrolled(node, "overflowX");
}, locationCouldBeScrolled = function(axis, node) {
  var ownerDocument = node.ownerDocument, current = node;
  do {
    typeof ShadowRoot < "u" && current instanceof ShadowRoot && (current = current.host);
    var isScrollable = elementCouldBeScrolled(axis, current);
    if (isScrollable) {
      var _a = getScrollVariables(axis, current), scrollHeight = _a[1], clientHeight = _a[2];
      if (scrollHeight > clientHeight)
        return !0;
    }
    current = current.parentNode;
  } while (current && current !== ownerDocument.body);
  return !1;
}, getVScrollVariables = function(_a) {
  var scrollTop = _a.scrollTop, scrollHeight = _a.scrollHeight, clientHeight = _a.clientHeight;
  return [
    scrollTop,
    scrollHeight,
    clientHeight
  ];
}, getHScrollVariables = function(_a) {
  var scrollLeft = _a.scrollLeft, scrollWidth = _a.scrollWidth, clientWidth = _a.clientWidth;
  return [
    scrollLeft,
    scrollWidth,
    clientWidth
  ];
}, elementCouldBeScrolled = function(axis, node) {
  return axis === "v" ? elementCouldBeVScrolled(node) : elementCouldBeHScrolled(node);
}, getScrollVariables = function(axis, node) {
  return axis === "v" ? getVScrollVariables(node) : getHScrollVariables(node);
}, getDirectionFactor = function(axis, direction) {
  return axis === "h" && direction === "rtl" ? -1 : 1;
}, handleScroll = function(axis, endTarget, event, sourceDelta, noOverscroll) {
  var directionFactor = getDirectionFactor(axis, window.getComputedStyle(endTarget).direction), delta = directionFactor * sourceDelta, target = event.target, targetInLock = endTarget.contains(target), shouldCancelScroll = !1, isDeltaPositive = delta > 0, availableScroll = 0, availableScrollTop = 0;
  do {
    if (!target)
      break;
    var _a = getScrollVariables(axis, target), position = _a[0], scroll_1 = _a[1], capacity = _a[2], elementScroll = scroll_1 - capacity - directionFactor * position;
    (position || elementScroll) && elementCouldBeScrolled(axis, target) && (availableScroll += elementScroll, availableScrollTop += position);
    var parent_1 = target.parentNode;
    target = parent_1 && parent_1.nodeType === Node.DOCUMENT_FRAGMENT_NODE ? parent_1.host : parent_1;
  } while (
    // portaled content
    !targetInLock && target !== document.body || // self content
    targetInLock && (endTarget.contains(target) || endTarget === target)
  );
  return (isDeltaPositive && (noOverscroll && Math.abs(availableScroll) < 1 || !noOverscroll && delta > availableScroll) || !isDeltaPositive && (noOverscroll && Math.abs(availableScrollTop) < 1 || !noOverscroll && -delta > availableScrollTop)) && (shouldCancelScroll = !0), shouldCancelScroll;
};

// vora/node_modules/react-remove-scroll/dist/es2015/SideEffect.js
var getTouchXY = function(event) {
  return "changedTouches" in event ? [event.changedTouches[0].clientX, event.changedTouches[0].clientY] : [0, 0];
}, getDeltaXY = function(event) {
  return [event.deltaX, event.deltaY];
}, extractRef = function(ref) {
  return ref && "current" in ref ? ref.current : ref;
}, deltaCompare = function(x, y) {
  return x[0] === y[0] && x[1] === y[1];
}, generateStyle = function(id) {
  return "\n  .block-interactivity-".concat(id, " {pointer-events: none;}\n  .allow-interactivity-").concat(id, " {pointer-events: all;}\n");
}, idCounter = 0, lockStack = [];
function RemoveScrollSideCar(props) {
  var shouldPreventQueue = React26.useRef([]), touchStartRef = React26.useRef([0, 0]), activeAxis = React26.useRef(), id = React26.useState(idCounter++)[0], Style2 = React26.useState(styleSingleton)[0], lastProps = React26.useRef(props);
  React26.useEffect(function() {
    lastProps.current = props;
  }, [props]), React26.useEffect(function() {
    if (props.inert) {
      document.body.classList.add("block-interactivity-".concat(id));
      var allow_1 = __spreadArray([props.lockRef.current], (props.shards || []).map(extractRef), !0).filter(Boolean);
      return allow_1.forEach(function(el) {
        return el.classList.add("allow-interactivity-".concat(id));
      }), function() {
        document.body.classList.remove("block-interactivity-".concat(id)), allow_1.forEach(function(el) {
          return el.classList.remove("allow-interactivity-".concat(id));
        });
      };
    }
  }, [props.inert, props.lockRef.current, props.shards]);
  var shouldCancelEvent = React26.useCallback(function(event, parent) {
    if ("touches" in event && event.touches.length === 2 || event.type === "wheel" && event.ctrlKey)
      return !lastProps.current.allowPinchZoom;
    var touch = getTouchXY(event), touchStart = touchStartRef.current, deltaX = "deltaX" in event ? event.deltaX : touchStart[0] - touch[0], deltaY = "deltaY" in event ? event.deltaY : touchStart[1] - touch[1], currentAxis, target = event.target, moveDirection = Math.abs(deltaX) > Math.abs(deltaY) ? "h" : "v";
    if ("touches" in event && moveDirection === "h" && target.type === "range")
      return !1;
    var selection = window.getSelection(), anchorNode = selection && selection.anchorNode, isTouchingSelection = anchorNode ? anchorNode === target || anchorNode.contains(target) : !1;
    if (isTouchingSelection)
      return !1;
    var canBeScrolledInMainDirection = locationCouldBeScrolled(moveDirection, target);
    if (!canBeScrolledInMainDirection)
      return !0;
    if (canBeScrolledInMainDirection ? currentAxis = moveDirection : (currentAxis = moveDirection === "v" ? "h" : "v", canBeScrolledInMainDirection = locationCouldBeScrolled(moveDirection, target)), !canBeScrolledInMainDirection)
      return !1;
    if (!activeAxis.current && "changedTouches" in event && (deltaX || deltaY) && (activeAxis.current = currentAxis), !currentAxis)
      return !0;
    var cancelingAxis = activeAxis.current || currentAxis;
    return handleScroll(cancelingAxis, parent, event, cancelingAxis === "h" ? deltaX : deltaY, !0);
  }, []), shouldPrevent = React26.useCallback(function(_event) {
    var event = _event;
    if (!(!lockStack.length || lockStack[lockStack.length - 1] !== Style2)) {
      var delta = "deltaY" in event ? getDeltaXY(event) : getTouchXY(event), sourceEvent = shouldPreventQueue.current.filter(function(e) {
        return e.name === event.type && (e.target === event.target || event.target === e.shadowParent) && deltaCompare(e.delta, delta);
      })[0];
      if (sourceEvent && sourceEvent.should) {
        event.cancelable && event.preventDefault();
        return;
      }
      if (!sourceEvent) {
        var shardNodes = (lastProps.current.shards || []).map(extractRef).filter(Boolean).filter(function(node) {
          return node.contains(event.target);
        }), shouldStop = shardNodes.length > 0 ? shouldCancelEvent(event, shardNodes[0]) : !lastProps.current.noIsolation;
        shouldStop && event.cancelable && event.preventDefault();
      }
    }
  }, []), shouldCancel = React26.useCallback(function(name, delta, target, should) {
    var event = { name, delta, target, should, shadowParent: getOutermostShadowParent(target) };
    shouldPreventQueue.current.push(event), setTimeout(function() {
      shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
        return e !== event;
      });
    }, 1);
  }, []), scrollTouchStart = React26.useCallback(function(event) {
    touchStartRef.current = getTouchXY(event), activeAxis.current = void 0;
  }, []), scrollWheel = React26.useCallback(function(event) {
    shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []), scrollTouchMove = React26.useCallback(function(event) {
    shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []);
  React26.useEffect(function() {
    return lockStack.push(Style2), props.setCallbacks({
      onScrollCapture: scrollWheel,
      onWheelCapture: scrollWheel,
      onTouchMoveCapture: scrollTouchMove
    }), document.addEventListener("wheel", shouldPrevent, nonPassive), document.addEventListener("touchmove", shouldPrevent, nonPassive), document.addEventListener("touchstart", scrollTouchStart, nonPassive), function() {
      lockStack = lockStack.filter(function(inst) {
        return inst !== Style2;
      }), document.removeEventListener("wheel", shouldPrevent, nonPassive), document.removeEventListener("touchmove", shouldPrevent, nonPassive), document.removeEventListener("touchstart", scrollTouchStart, nonPassive);
    };
  }, []);
  var removeScrollBar = props.removeScrollBar, inert = props.inert;
  return React26.createElement(
    React26.Fragment,
    null,
    inert ? React26.createElement(Style2, { styles: generateStyle(id) }) : null,
    removeScrollBar ? React26.createElement(RemoveScrollBar, { noRelative: props.noRelative, gapMode: props.gapMode }) : null
  );
}
function getOutermostShadowParent(node) {
  for (var shadowParent = null; node !== null; )
    node instanceof ShadowRoot && (shadowParent = node.host, node = node.host), node = node.parentNode;
  return shadowParent;
}

// vora/node_modules/react-remove-scroll/dist/es2015/sidecar.js
var sidecar_default = exportSidecar(effectCar, RemoveScrollSideCar);

// vora/node_modules/react-remove-scroll/dist/es2015/Combination.js
var ReactRemoveScroll = React27.forwardRef(function(props, ref) {
  return React27.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
});
ReactRemoveScroll.classNames = RemoveScroll.classNames;
var Combination_default = ReactRemoveScroll;

// vora/node_modules/aria-hidden/dist/es2015/index.js
var getDefaultParent = function(originalTarget) {
  if (typeof document > "u")
    return null;
  var sampleTarget = Array.isArray(originalTarget) ? originalTarget[0] : originalTarget;
  return sampleTarget.ownerDocument.body;
}, counterMap = /* @__PURE__ */ new WeakMap(), uncontrolledNodes = /* @__PURE__ */ new WeakMap(), markerMap = {}, lockCount = 0, unwrapHost = function(node) {
  return node && (node.host || unwrapHost(node.parentNode));
}, correctTargets = function(parent, targets) {
  return targets.map(function(target) {
    if (parent.contains(target))
      return target;
    var correctedTarget = unwrapHost(target);
    return correctedTarget && parent.contains(correctedTarget) ? correctedTarget : (console.error("aria-hidden", target, "in not contained inside", parent, ". Doing nothing"), null);
  }).filter(function(x) {
    return !!x;
  });
}, applyAttributeToOthers = function(originalTarget, parentNode, markerName, controlAttribute) {
  var targets = correctTargets(parentNode, Array.isArray(originalTarget) ? originalTarget : [originalTarget]);
  markerMap[markerName] || (markerMap[markerName] = /* @__PURE__ */ new WeakMap());
  var markerCounter = markerMap[markerName], hiddenNodes = [], elementsToKeep = /* @__PURE__ */ new Set(), elementsToStop = new Set(targets), keep = function(el) {
    !el || elementsToKeep.has(el) || (elementsToKeep.add(el), keep(el.parentNode));
  };
  targets.forEach(keep);
  var deep = function(parent) {
    !parent || elementsToStop.has(parent) || Array.prototype.forEach.call(parent.children, function(node) {
      if (elementsToKeep.has(node))
        deep(node);
      else
        try {
          var attr = node.getAttribute(controlAttribute), alreadyHidden = attr !== null && attr !== "false", counterValue = (counterMap.get(node) || 0) + 1, markerValue = (markerCounter.get(node) || 0) + 1;
          counterMap.set(node, counterValue), markerCounter.set(node, markerValue), hiddenNodes.push(node), counterValue === 1 && alreadyHidden && uncontrolledNodes.set(node, !0), markerValue === 1 && node.setAttribute(markerName, "true"), alreadyHidden || node.setAttribute(controlAttribute, "true");
        } catch (e) {
          console.error("aria-hidden: cannot operate on ", node, e);
        }
    });
  };
  return deep(parentNode), elementsToKeep.clear(), lockCount++, function() {
    hiddenNodes.forEach(function(node) {
      var counterValue = counterMap.get(node) - 1, markerValue = markerCounter.get(node) - 1;
      counterMap.set(node, counterValue), markerCounter.set(node, markerValue), counterValue || (uncontrolledNodes.has(node) || node.removeAttribute(controlAttribute), uncontrolledNodes.delete(node)), markerValue || node.removeAttribute(markerName);
    }), lockCount--, lockCount || (counterMap = /* @__PURE__ */ new WeakMap(), counterMap = /* @__PURE__ */ new WeakMap(), uncontrolledNodes = /* @__PURE__ */ new WeakMap(), markerMap = {});
  };
}, hideOthers = function(originalTarget, parentNode, markerName) {
  markerName === void 0 && (markerName = "data-aria-hidden");
  var targets = Array.from(Array.isArray(originalTarget) ? originalTarget : [originalTarget]), activeParentNode = parentNode || getDefaultParent(originalTarget);
  return activeParentNode ? (targets.push.apply(targets, Array.from(activeParentNode.querySelectorAll("[aria-live], script"))), applyAttributeToOthers(targets, activeParentNode, markerName, "aria-hidden")) : function() {
    return null;
  };
};

// vora/node_modules/@radix-ui/react-dialog/dist/index.mjs
var import_jsx_runtime10 = require("react/jsx-runtime"), __defProp19 = Object.defineProperty, __name18 = (target, value) => __defProp19(target, "name", { value, configurable: !0 }), DIALOG_NAME = "Dialog", [createDialogContext, createDialogScope] = createContextScope(DIALOG_NAME), [DialogProvider, useDialogContext] = createDialogContext(DIALOG_NAME), Dialog = /* @__PURE__ */ __name18((props) => {
  let {
    __scopeDialog,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, triggerRef = React28.useRef(null), contentRef = React28.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DIALOG_NAME
  }), [titleCount, setTitleCount] = React28.useState(0), [descriptionCount, setDescriptionCount] = React28.useState(0);
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
    DialogProvider,
    {
      scope: __scopeDialog,
      triggerRef,
      contentRef,
      contentId: useId(),
      titleId: useId(),
      descriptionId: useId(),
      titlePresent: titleCount > 0,
      descriptionPresent: descriptionCount > 0,
      setTitleCount,
      setDescriptionCount,
      open,
      onOpenChange: setOpen,
      onOpenToggle: React28.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children
    }
  );
}, "Dialog"), TRIGGER_NAME = "DialogTrigger", DialogTrigger = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...triggerProps } = props, context = useDialogContext(TRIGGER_NAME, __scopeDialog), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      Primitive.button,
      {
        type: "button",
        "aria-haspopup": "dialog",
        "aria-expanded": context.open,
        "aria-controls": context.open ? context.contentId : void 0,
        "data-state": getState(context.open),
        ...triggerProps,
        ref: composedTriggerRef,
        onClick: composeEventHandlers(props.onClick, context.onOpenToggle)
      }
    );
  }, "DialogTrigger")
), PORTAL_NAME = "DialogPortal", [PortalProvider, usePortalContext] = createDialogContext(PORTAL_NAME, {
  forceMount: void 0
}), DialogPortal = /* @__PURE__ */ __name18((props) => {
  let { __scopeDialog, forceMount, children, container } = props, context = useDialogContext(PORTAL_NAME, __scopeDialog);
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(PortalProvider, { scope: __scopeDialog, forceMount, children: React28.Children.map(children, (child) => /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Portal, { asChild: !0, container, children: child }) })) });
}, "DialogPortal"), OVERLAY_NAME = "DialogOverlay", DialogOverlay = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let portalContext = usePortalContext(OVERLAY_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, props.__scopeDialog);
    return context.modal ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(DialogOverlayImpl, { ...overlayProps, ref: forwardedRef }) }) : null;
  }, "DialogOverlay")
), Slot = createSlot("DialogOverlay.RemoveScroll"), DialogOverlayImpl = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, __scopeDialog), registerDismissableSurface = useDismissableLayerSurface(), composedRefs = useComposedRefs(forwardedRef, registerDismissableSurface);
    return (
      // Make sure `Content` is scrollable even when it doesn't live inside `RemoveScroll`
      // ie. when `Overlay` and `Content` are siblings
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Combination_default, { as: Slot, allowPinchZoom: !0, shards: [context.contentRef], children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        Primitive.div,
        {
          "data-state": getState(context.open),
          ...overlayProps,
          ref: composedRefs,
          style: { pointerEvents: "auto", ...overlayProps.style }
        }
      ) })
    );
  }, "DialogOverlayImpl")
), CONTENT_NAME = "DialogContent", DialogContent = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(DialogContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(DialogContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "DialogContent")
), DialogContentModal = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), contentRef = React28.useRef(null), composedRefs = useComposedRefs(forwardedRef, context.contentRef, contentRef);
    return React28.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      DialogContentImpl,
      {
        ...props,
        ref: composedRefs,
        trapFocus: context.open,
        disableOutsidePointerEvents: context.open,
        onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => {
          event.preventDefault(), context.triggerRef.current?.focus();
        }),
        onPointerDownOutside: composeEventHandlers(props.onPointerDownOutside, (event) => {
          let originalEvent = event.detail.originalEvent, ctrlLeftClick = originalEvent.button === 0 && originalEvent.ctrlKey === !0;
          (originalEvent.button === 2 || ctrlLeftClick) && event.preventDefault();
        }),
        onFocusOutside: composeEventHandlers(
          props.onFocusOutside,
          (event) => event.preventDefault()
        )
      }
    );
  }, "DialogContentModal")
), DialogContentNonModal = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), hasInteractedOutsideRef = React28.useRef(!1), hasPointerDownOutsideRef = React28.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      DialogContentImpl,
      {
        ...props,
        ref: forwardedRef,
        trapFocus: !1,
        disableOutsidePointerEvents: !1,
        onCloseAutoFocus: (event) => {
          props.onCloseAutoFocus?.(event), event.defaultPrevented || (hasInteractedOutsideRef.current || context.triggerRef.current?.focus(), event.preventDefault()), hasInteractedOutsideRef.current = !1, hasPointerDownOutsideRef.current = !1;
        },
        onInteractOutside: (event) => {
          props.onInteractOutside?.(event), event.defaultPrevented || (hasInteractedOutsideRef.current = !0, event.detail.originalEvent.type === "pointerdown" && (hasPointerDownOutsideRef.current = !0));
          let target = event.target;
          context.triggerRef.current?.contains(target) && event.preventDefault(), event.detail.originalEvent.type === "focusin" && hasPointerDownOutsideRef.current && event.preventDefault();
        }
      }
    );
  }, "DialogContentNonModal")
), DialogContentImpl = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, trapFocus, onOpenAutoFocus, onCloseAutoFocus, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, __scopeDialog);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(import_jsx_runtime10.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
          DismissableLayer,
          {
            role: "dialog",
            id: context.contentId,
            "aria-describedby": context.descriptionPresent ? context.descriptionId : void 0,
            "aria-labelledby": context.titlePresent ? context.titleId : void 0,
            "data-state": getState(context.open),
            ...contentProps,
            ref: forwardedRef,
            deferPointerDownOutside: !0,
            onDismiss: () => context.onOpenChange(!1)
          }
        )
      }
    ) });
  }, "DialogContentImpl")
), TITLE_NAME = "DialogTitle", DialogTitle = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...titleProps } = props, context = useDialogContext(TITLE_NAME, __scopeDialog), { setTitleCount } = context;
    return useLayoutEffect2(() => (setTitleCount((count3) => count3 + 1), () => setTitleCount((count3) => count3 - 1)), [setTitleCount]), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.h2, { id: context.titleId, ...titleProps, ref: forwardedRef });
  }, "DialogTitle")
), DESCRIPTION_NAME = "DialogDescription", DialogDescription = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...descriptionProps } = props, context = useDialogContext(DESCRIPTION_NAME, __scopeDialog), { setDescriptionCount } = context;
    return useLayoutEffect2(() => (setDescriptionCount((count3) => count3 + 1), () => setDescriptionCount((count3) => count3 - 1)), [setDescriptionCount]), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.p, { id: context.descriptionId, ...descriptionProps, ref: forwardedRef });
  }, "DialogDescription")
), CLOSE_NAME = "DialogClose", DialogClose = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...closeProps } = props, context = useDialogContext(CLOSE_NAME, __scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "DialogClose")
), WarningProvider = /* @__PURE__ */ __name18((props) => props.children, "WarningProvider");
function getState(open) {
  return open ? "open" : "closed";
}
__name18(getState, "getState");

// vora/node_modules/@radix-ui/react-use-size/dist/index.mjs
var React29 = __toESM(require("react"), 1);
var __defProp20 = Object.defineProperty, __name19 = (target, value) => __defProp20(target, "name", { value, configurable: !0 });
function useSize(element) {
  let [size4, setSize] = React29.useState(void 0);
  return useLayoutEffect2(() => {
    if (element) {
      setSize({ width: element.offsetWidth, height: element.offsetHeight });
      let resizeObserver = new ResizeObserver((entries) => {
        if (!Array.isArray(entries) || !entries.length)
          return;
        let entry = entries[0], width, height;
        if ("borderBoxSize" in entry) {
          let borderSizeEntry = entry.borderBoxSize, borderSize = Array.isArray(borderSizeEntry) ? borderSizeEntry[0] : borderSizeEntry;
          width = borderSize.inlineSize, height = borderSize.blockSize;
        } else
          width = element.offsetWidth, height = element.offsetHeight;
        setSize({ width, height });
      });
      return resizeObserver.observe(element, { box: "border-box" }), () => resizeObserver.unobserve(element);
    } else
      setSize(void 0);
  }, [element]), size4;
}
__name19(useSize, "useSize");

// vora/node_modules/@radix-ui/react-menu/dist/index.mjs
var React35 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-popper/dist/index.mjs
var React32 = __toESM(require("react"), 1);

// vora/node_modules/@floating-ui/utils/dist/floating-ui.utils.mjs
var sides = ["top", "right", "bottom", "left"];
var min = Math.min, max = Math.max, round = Math.round, floor = Math.floor, createCoords = (v) => ({
  x: v,
  y: v
}), oppositeSideMap = {
  left: "right",
  right: "left",
  bottom: "top",
  top: "bottom"
};
function clamp(start, value, end) {
  return max(start, min(value, end));
}
function evaluate(value, param) {
  return typeof value == "function" ? value(param) : value;
}
function getSide(placement) {
  return placement.split("-")[0];
}
function getAlignment(placement) {
  return placement.split("-")[1];
}
function getOppositeAxis(axis) {
  return axis === "x" ? "y" : "x";
}
function getAxisLength(axis) {
  return axis === "y" ? "height" : "width";
}
function getSideAxis(placement) {
  let firstChar = placement[0];
  return firstChar === "t" || firstChar === "b" ? "y" : "x";
}
function getAlignmentAxis(placement) {
  return getOppositeAxis(getSideAxis(placement));
}
function getAlignmentSides(placement, rects, rtl) {
  rtl === void 0 && (rtl = !1);
  let alignment = getAlignment(placement), alignmentAxis = getAlignmentAxis(placement), length = getAxisLength(alignmentAxis), mainAlignmentSide = alignmentAxis === "x" ? alignment === (rtl ? "end" : "start") ? "right" : "left" : alignment === "start" ? "bottom" : "top";
  return rects.reference[length] > rects.floating[length] && (mainAlignmentSide = getOppositePlacement(mainAlignmentSide)), [mainAlignmentSide, getOppositePlacement(mainAlignmentSide)];
}
function getExpandedPlacements(placement) {
  let oppositePlacement = getOppositePlacement(placement);
  return [getOppositeAlignmentPlacement(placement), oppositePlacement, getOppositeAlignmentPlacement(oppositePlacement)];
}
function getOppositeAlignmentPlacement(placement) {
  return placement.includes("start") ? placement.replace("start", "end") : placement.replace("end", "start");
}
var lrPlacement = ["left", "right"], rlPlacement = ["right", "left"], tbPlacement = ["top", "bottom"], btPlacement = ["bottom", "top"];
function getSideList(side, isStart, rtl) {
  switch (side) {
    case "top":
    case "bottom":
      return rtl ? isStart ? rlPlacement : lrPlacement : isStart ? lrPlacement : rlPlacement;
    case "left":
    case "right":
      return isStart ? tbPlacement : btPlacement;
    default:
      return [];
  }
}
function getOppositeAxisPlacements(placement, flipAlignment, direction, rtl) {
  let alignment = getAlignment(placement), list = getSideList(getSide(placement), direction === "start", rtl);
  return alignment && (list = list.map((side) => side + "-" + alignment), flipAlignment && (list = list.concat(list.map(getOppositeAlignmentPlacement)))), list;
}
function getOppositePlacement(placement) {
  let side = getSide(placement);
  return oppositeSideMap[side] + placement.slice(side.length);
}
function expandPaddingObject(padding) {
  var _padding$top, _padding$right, _padding$bottom, _padding$left;
  return {
    top: (_padding$top = padding.top) != null ? _padding$top : 0,
    right: (_padding$right = padding.right) != null ? _padding$right : 0,
    bottom: (_padding$bottom = padding.bottom) != null ? _padding$bottom : 0,
    left: (_padding$left = padding.left) != null ? _padding$left : 0
  };
}
function getPaddingObject(padding) {
  return typeof padding != "number" ? expandPaddingObject(padding) : {
    top: padding,
    right: padding,
    bottom: padding,
    left: padding
  };
}
function rectToClientRect(rect) {
  let {
    x,
    y,
    width,
    height
  } = rect;
  return {
    width,
    height,
    top: y,
    left: x,
    right: x + width,
    bottom: y + height,
    x,
    y
  };
}

// vora/node_modules/@floating-ui/core/dist/floating-ui.core.mjs
function computeCoordsFromPlacement(_ref, placement, rtl) {
  let {
    reference,
    floating
  } = _ref, sideAxis = getSideAxis(placement), alignmentAxis = getAlignmentAxis(placement), alignLength = getAxisLength(alignmentAxis), side = getSide(placement), isVertical = sideAxis === "y", commonX = reference.x + reference.width / 2 - floating.width / 2, commonY = reference.y + reference.height / 2 - floating.height / 2, commonAlign = reference[alignLength] / 2 - floating[alignLength] / 2, coords;
  switch (side) {
    case "top":
      coords = {
        x: commonX,
        y: reference.y - floating.height
      };
      break;
    case "bottom":
      coords = {
        x: commonX,
        y: reference.y + reference.height
      };
      break;
    case "right":
      coords = {
        x: reference.x + reference.width,
        y: commonY
      };
      break;
    case "left":
      coords = {
        x: reference.x - floating.width,
        y: commonY
      };
      break;
    default:
      coords = {
        x: reference.x,
        y: reference.y
      };
  }
  let alignment = getAlignment(placement);
  return alignment && (coords[alignmentAxis] += commonAlign * (alignment === "end" ? 1 : -1) * (rtl && isVertical ? -1 : 1)), coords;
}
async function detectOverflow(state, options2) {
  var _await$platform$isEle;
  options2 === void 0 && (options2 = {});
  let {
    x,
    y,
    platform: platform2,
    rects,
    elements,
    strategy
  } = state, {
    boundary = "clippingAncestors",
    rootBoundary = "viewport",
    elementContext = "floating",
    altBoundary = !1,
    padding = 0
  } = evaluate(options2, state), paddingObject = getPaddingObject(padding), element = elements[altBoundary ? elementContext === "floating" ? "reference" : "floating" : elementContext], clippingClientRect = rectToClientRect(await platform2.getClippingRect({
    element: (_await$platform$isEle = await (platform2.isElement == null ? void 0 : platform2.isElement(element))) == null || _await$platform$isEle ? element : element.contextElement || await (platform2.getDocumentElement == null ? void 0 : platform2.getDocumentElement(elements.floating)),
    boundary,
    rootBoundary,
    strategy
  })), rect = elementContext === "floating" ? {
    x,
    y,
    width: rects.floating.width,
    height: rects.floating.height
  } : rects.reference, offsetParent = await (platform2.getOffsetParent == null ? void 0 : platform2.getOffsetParent(elements.floating)), offsetScale = await (platform2.isElement == null ? void 0 : platform2.isElement(offsetParent)) && await (platform2.getScale == null ? void 0 : platform2.getScale(offsetParent)) || {
    x: 1,
    y: 1
  }, elementClientRect = rectToClientRect(platform2.convertOffsetParentRelativeRectToViewportRelativeRect ? await platform2.convertOffsetParentRelativeRectToViewportRelativeRect({
    elements,
    rect,
    offsetParent,
    strategy
  }) : rect);
  return {
    top: (clippingClientRect.top - elementClientRect.top + paddingObject.top) / offsetScale.y,
    bottom: (elementClientRect.bottom - clippingClientRect.bottom + paddingObject.bottom) / offsetScale.y,
    left: (clippingClientRect.left - elementClientRect.left + paddingObject.left) / offsetScale.x,
    right: (elementClientRect.right - clippingClientRect.right + paddingObject.right) / offsetScale.x
  };
}
var MAX_RESET_COUNT = 50, computePosition = async (reference, floating, config) => {
  let {
    placement = "bottom",
    strategy = "absolute",
    middleware = [],
    platform: platform2
  } = config, platformWithDetectOverflow = platform2.detectOverflow ? platform2 : {
    ...platform2,
    detectOverflow
  }, rtl = await (platform2.isRTL == null ? void 0 : platform2.isRTL(floating)), rects = await platform2.getElementRects({
    reference,
    floating,
    strategy
  }), {
    x,
    y
  } = computeCoordsFromPlacement(rects, placement, rtl), statefulPlacement = placement, resetCount = 0, middlewareData = {};
  for (let i = 0; i < middleware.length; i++) {
    let currentMiddleware = middleware[i];
    if (!currentMiddleware)
      continue;
    let {
      name,
      fn
    } = currentMiddleware, {
      x: nextX,
      y: nextY,
      data,
      reset
    } = await fn({
      x,
      y,
      initialPlacement: placement,
      placement: statefulPlacement,
      strategy,
      middlewareData,
      rects,
      platform: platformWithDetectOverflow,
      elements: {
        reference,
        floating
      }
    });
    x = nextX ?? x, y = nextY ?? y, middlewareData[name] = {
      ...middlewareData[name],
      ...data
    }, reset && resetCount < MAX_RESET_COUNT && (resetCount++, typeof reset == "object" && (reset.placement && (statefulPlacement = reset.placement), reset.rects && (rects = reset.rects === !0 ? await platform2.getElementRects({
      reference,
      floating,
      strategy
    }) : reset.rects), {
      x,
      y
    } = computeCoordsFromPlacement(rects, statefulPlacement, rtl)), i = -1);
  }
  return {
    x,
    y,
    placement: statefulPlacement,
    strategy,
    middlewareData
  };
}, arrow = (options2) => ({
  name: "arrow",
  options: options2,
  async fn(state) {
    let {
      x,
      y,
      placement,
      rects,
      platform: platform2,
      elements,
      middlewareData
    } = state, {
      element,
      padding = 0
    } = evaluate(options2, state) || {};
    if (element == null)
      return {};
    let paddingObject = getPaddingObject(padding), coords = {
      x,
      y
    }, axis = getAlignmentAxis(placement), length = getAxisLength(axis), arrowDimensions = await platform2.getDimensions(element), isYAxis = axis === "y", minProp = isYAxis ? "top" : "left", maxProp = isYAxis ? "bottom" : "right", clientProp = isYAxis ? "clientHeight" : "clientWidth", endDiff = rects.reference[length] + rects.reference[axis] - coords[axis] - rects.floating[length], startDiff = coords[axis] - rects.reference[axis], arrowOffsetParent = await (platform2.getOffsetParent == null ? void 0 : platform2.getOffsetParent(element)), clientSize = arrowOffsetParent ? arrowOffsetParent[clientProp] : 0;
    (!clientSize || !await (platform2.isElement == null ? void 0 : platform2.isElement(arrowOffsetParent))) && (clientSize = elements.floating[clientProp] || rects.floating[length]);
    let centerToReference = endDiff / 2 - startDiff / 2, largestPossiblePadding = clientSize / 2 - arrowDimensions[length] / 2 - 1, minPadding = min(paddingObject[minProp], largestPossiblePadding), maxPadding = min(paddingObject[maxProp], largestPossiblePadding), max2 = clientSize - arrowDimensions[length] - maxPadding, center = clientSize / 2 - arrowDimensions[length] / 2 + centerToReference, offset4 = clamp(minPadding, center, max2), shouldAddOffset = !middlewareData.arrow && getAlignment(placement) != null && center !== offset4 && rects.reference[length] / 2 - (center < minPadding ? minPadding : maxPadding) - arrowDimensions[length] / 2 < 0, alignmentOffset = shouldAddOffset ? center < minPadding ? center - minPadding : center - max2 : 0;
    return {
      [axis]: coords[axis] + alignmentOffset,
      data: {
        [axis]: offset4,
        centerOffset: center - offset4 - alignmentOffset,
        ...shouldAddOffset && {
          alignmentOffset
        }
      },
      reset: shouldAddOffset
    };
  }
});
var flip = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "flip",
    options: options2,
    async fn(state) {
      var _middlewareData$arrow, _middlewareData$flip;
      let {
        placement,
        middlewareData,
        rects,
        initialPlacement,
        platform: platform2,
        elements
      } = state, {
        mainAxis: checkMainAxis = !0,
        crossAxis: checkCrossAxis = !0,
        fallbackPlacements: specifiedFallbackPlacements,
        fallbackStrategy = "bestFit",
        fallbackAxisSideDirection = "none",
        flipAlignment = !0,
        ...detectOverflowOptions
      } = evaluate(options2, state);
      if ((_middlewareData$arrow = middlewareData.arrow) != null && _middlewareData$arrow.alignmentOffset)
        return {};
      let side = getSide(placement), initialSideAxis = getSideAxis(initialPlacement), isBasePlacement = getSide(initialPlacement) === initialPlacement, rtl = await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)), fallbackPlacements = specifiedFallbackPlacements || (isBasePlacement || !flipAlignment ? [getOppositePlacement(initialPlacement)] : getExpandedPlacements(initialPlacement)), hasFallbackAxisSideDirection = fallbackAxisSideDirection !== "none";
      !specifiedFallbackPlacements && hasFallbackAxisSideDirection && fallbackPlacements.push(...getOppositeAxisPlacements(initialPlacement, flipAlignment, fallbackAxisSideDirection, rtl));
      let placements2 = [initialPlacement, ...fallbackPlacements], overflow = await platform2.detectOverflow(state, detectOverflowOptions), overflows = [], overflowsData = ((_middlewareData$flip = middlewareData.flip) == null ? void 0 : _middlewareData$flip.overflows) || [];
      if (checkMainAxis && overflows.push(overflow[side]), checkCrossAxis) {
        let sides2 = getAlignmentSides(placement, rects, rtl);
        overflows.push(overflow[sides2[0]], overflow[sides2[1]]);
      }
      if (overflowsData = [...overflowsData, {
        placement,
        overflows
      }], !overflows.every((side2) => side2 <= 0)) {
        var _middlewareData$flip2, _overflowsData$filter;
        let nextIndex = (((_middlewareData$flip2 = middlewareData.flip) == null ? void 0 : _middlewareData$flip2.index) || 0) + 1, nextPlacement = placements2[nextIndex];
        if (nextPlacement && (!(checkCrossAxis === "alignment" ? initialSideAxis !== getSideAxis(nextPlacement) : !1) || // We leave the current main axis only if every placement on that axis
        // overflows the main axis.
        overflowsData.every((d) => getSideAxis(d.placement) === initialSideAxis ? d.overflows[0] > 0 : !0)))
          return {
            data: {
              index: nextIndex,
              overflows: overflowsData
            },
            reset: {
              placement: nextPlacement
            }
          };
        let resetPlacement = (_overflowsData$filter = overflowsData.filter((d) => d.overflows[0] <= 0).sort((a, b) => a.overflows[1] - b.overflows[1])[0]) == null ? void 0 : _overflowsData$filter.placement;
        if (!resetPlacement)
          switch (fallbackStrategy) {
            case "bestFit": {
              var _overflowsData$filter2;
              let placement2 = (_overflowsData$filter2 = overflowsData.filter((d) => {
                if (hasFallbackAxisSideDirection) {
                  let currentSideAxis = getSideAxis(d.placement);
                  return currentSideAxis === initialSideAxis || // Create a bias to the `y` side axis due to horizontal
                  // reading directions favoring greater width.
                  currentSideAxis === "y";
                }
                return !0;
              }).map((d) => [d.placement, d.overflows.filter((overflow2) => overflow2 > 0).reduce((acc, overflow2) => acc + overflow2, 0)]).sort((a, b) => a[1] - b[1])[0]) == null ? void 0 : _overflowsData$filter2[0];
              placement2 && (resetPlacement = placement2);
              break;
            }
            case "initialPlacement":
              resetPlacement = initialPlacement;
              break;
          }
        if (placement !== resetPlacement)
          return {
            reset: {
              placement: resetPlacement
            }
          };
      }
      return {};
    }
  };
};
function getSideOffsets(overflow, rect) {
  return {
    top: overflow.top - rect.height,
    right: overflow.right - rect.width,
    bottom: overflow.bottom - rect.height,
    left: overflow.left - rect.width
  };
}
function isAnySideFullyClipped(overflow) {
  return sides.some((side) => overflow[side] >= 0);
}
var hide = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "hide",
    options: options2,
    async fn(state) {
      let {
        rects,
        platform: platform2
      } = state, {
        strategy = "referenceHidden",
        ...detectOverflowOptions
      } = evaluate(options2, state);
      switch (strategy) {
        case "referenceHidden": {
          let overflow = await platform2.detectOverflow(state, {
            ...detectOverflowOptions,
            elementContext: "reference"
          }), offsets = getSideOffsets(overflow, rects.reference);
          return {
            data: {
              referenceHiddenOffsets: offsets,
              referenceHidden: isAnySideFullyClipped(offsets)
            }
          };
        }
        case "escaped": {
          let overflow = await platform2.detectOverflow(state, {
            ...detectOverflowOptions,
            altBoundary: !0
          }), offsets = getSideOffsets(overflow, rects.floating);
          return {
            data: {
              escapedOffsets: offsets,
              escaped: isAnySideFullyClipped(offsets)
            }
          };
        }
        default:
          return {};
      }
    }
  };
};
var originSides = /* @__PURE__ */ new Set(["left", "top"]);
async function convertValueToCoords(state, options2) {
  let {
    placement,
    platform: platform2,
    elements
  } = state, rtl = await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)), side = getSide(placement), alignment = getAlignment(placement), isVertical = getSideAxis(placement) === "y", mainAxisMulti = originSides.has(side) ? -1 : 1, crossAxisMulti = rtl && isVertical ? -1 : 1, rawValue = evaluate(options2, state), {
    mainAxis,
    crossAxis,
    alignmentAxis
  } = typeof rawValue == "number" ? {
    mainAxis: rawValue,
    crossAxis: 0,
    alignmentAxis: null
  } : {
    mainAxis: rawValue.mainAxis || 0,
    crossAxis: rawValue.crossAxis || 0,
    alignmentAxis: rawValue.alignmentAxis
  };
  return alignment && typeof alignmentAxis == "number" && (crossAxis = alignment === "end" ? alignmentAxis * -1 : alignmentAxis), isVertical ? {
    x: crossAxis * crossAxisMulti,
    y: mainAxis * mainAxisMulti
  } : {
    x: mainAxis * mainAxisMulti,
    y: crossAxis * crossAxisMulti
  };
}
var offset = function(options2) {
  return options2 === void 0 && (options2 = 0), {
    name: "offset",
    options: options2,
    async fn(state) {
      var _middlewareData$offse, _middlewareData$arrow;
      let {
        x,
        y,
        placement,
        middlewareData
      } = state, diffCoords = await convertValueToCoords(state, options2);
      return placement === ((_middlewareData$offse = middlewareData.offset) == null ? void 0 : _middlewareData$offse.placement) && (_middlewareData$arrow = middlewareData.arrow) != null && _middlewareData$arrow.alignmentOffset ? {} : {
        x: x + diffCoords.x,
        y: y + diffCoords.y,
        data: {
          ...diffCoords,
          placement
        }
      };
    }
  };
}, shift = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "shift",
    options: options2,
    async fn(state) {
      let {
        x,
        y,
        placement,
        platform: platform2
      } = state, {
        mainAxis: checkMainAxis = !0,
        crossAxis: checkCrossAxis = !1,
        limiter = {
          fn: (_ref) => {
            let {
              x: x2,
              y: y2
            } = _ref;
            return {
              x: x2,
              y: y2
            };
          }
        },
        ...detectOverflowOptions
      } = evaluate(options2, state), coords = {
        x,
        y
      }, overflow = await platform2.detectOverflow(state, detectOverflowOptions), crossAxis = getSideAxis(placement), mainAxis = getOppositeAxis(crossAxis), mainAxisCoord = coords[mainAxis], crossAxisCoord = coords[crossAxis], clampCoord = (axis, coord) => clamp(coord + overflow[axis === "y" ? "top" : "left"], coord, coord - overflow[axis === "y" ? "bottom" : "right"]);
      checkMainAxis && (mainAxisCoord = clampCoord(mainAxis, mainAxisCoord)), checkCrossAxis && (crossAxisCoord = clampCoord(crossAxis, crossAxisCoord));
      let limitedCoords = limiter.fn({
        ...state,
        [mainAxis]: mainAxisCoord,
        [crossAxis]: crossAxisCoord
      });
      return {
        ...limitedCoords,
        data: {
          x: limitedCoords.x - x,
          y: limitedCoords.y - y,
          enabled: {
            [mainAxis]: checkMainAxis,
            [crossAxis]: checkCrossAxis
          }
        }
      };
    }
  };
}, limitShift = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    options: options2,
    fn(state) {
      var _rawOffset$mainAxis, _rawOffset$crossAxis;
      let {
        x,
        y,
        placement,
        rects,
        middlewareData
      } = state, {
        offset: offset4 = 0,
        mainAxis: checkMainAxis = !0,
        crossAxis: checkCrossAxis = !0
      } = evaluate(options2, state), coords = {
        x,
        y
      }, crossAxis = getSideAxis(placement), mainAxis = getOppositeAxis(crossAxis), mainAxisCoord = coords[mainAxis], crossAxisCoord = coords[crossAxis], rawOffset = evaluate(offset4, state), computedOffset = typeof rawOffset == "number" ? {
        mainAxis: rawOffset,
        crossAxis: 0
      } : {
        mainAxis: (_rawOffset$mainAxis = rawOffset.mainAxis) != null ? _rawOffset$mainAxis : 0,
        crossAxis: (_rawOffset$crossAxis = rawOffset.crossAxis) != null ? _rawOffset$crossAxis : 0
      };
      if (checkMainAxis) {
        let len = mainAxis === "y" ? "height" : "width", limitMin = rects.reference[mainAxis] - rects.floating[len] + computedOffset.mainAxis, limitMax = rects.reference[mainAxis] + rects.reference[len] - computedOffset.mainAxis;
        mainAxisCoord < limitMin ? mainAxisCoord = limitMin : mainAxisCoord > limitMax && (mainAxisCoord = limitMax);
      }
      if (checkCrossAxis) {
        var _middlewareData$offse, _middlewareData$offse2;
        let len = mainAxis === "y" ? "width" : "height", isOriginSide = originSides.has(getSide(placement)), limitMin = rects.reference[crossAxis] - rects.floating[len] + (isOriginSide && ((_middlewareData$offse = middlewareData.offset) == null ? void 0 : _middlewareData$offse[crossAxis]) || 0) + (isOriginSide ? 0 : computedOffset.crossAxis), limitMax = rects.reference[crossAxis] + rects.reference[len] + (isOriginSide ? 0 : ((_middlewareData$offse2 = middlewareData.offset) == null ? void 0 : _middlewareData$offse2[crossAxis]) || 0) - (isOriginSide ? computedOffset.crossAxis : 0);
        crossAxisCoord < limitMin ? crossAxisCoord = limitMin : crossAxisCoord > limitMax && (crossAxisCoord = limitMax);
      }
      return {
        [mainAxis]: mainAxisCoord,
        [crossAxis]: crossAxisCoord
      };
    }
  };
}, size = function(options2) {
  return options2 === void 0 && (options2 = {}), {
    name: "size",
    options: options2,
    async fn(state) {
      let {
        placement,
        rects,
        platform: platform2,
        elements
      } = state, {
        apply: apply2 = () => {
        },
        ...detectOverflowOptions
      } = evaluate(options2, state), overflow = await platform2.detectOverflow(state, detectOverflowOptions), side = getSide(placement), alignment = getAlignment(placement), isYAxis = getSideAxis(placement) === "y", {
        width,
        height
      } = rects.floating, heightSide, widthSide;
      side === "top" || side === "bottom" ? (heightSide = side, widthSide = alignment === (await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)) ? "start" : "end") ? "left" : "right") : (widthSide = side, heightSide = alignment === "end" ? "top" : "bottom");
      let maximumClippingHeight = height - overflow.top - overflow.bottom, maximumClippingWidth = width - overflow.left - overflow.right, overflowAvailableHeight = min(height - overflow[heightSide], maximumClippingHeight), overflowAvailableWidth = min(width - overflow[widthSide], maximumClippingWidth), shiftData = state.middlewareData.shift, noShift = !shiftData, availableHeight = overflowAvailableHeight, availableWidth = overflowAvailableWidth;
      shiftData != null && shiftData.enabled.x && (availableWidth = maximumClippingWidth), shiftData != null && shiftData.enabled.y && (availableHeight = maximumClippingHeight), noShift && !alignment && (isYAxis ? availableWidth = width - 2 * max(overflow.left, overflow.right) : availableHeight = height - 2 * max(overflow.top, overflow.bottom)), await apply2({
        ...state,
        availableWidth,
        availableHeight
      });
      let nextDimensions = await platform2.getDimensions(elements.floating);
      return width !== nextDimensions.width || height !== nextDimensions.height ? {
        reset: {
          rects: !0
        }
      } : {};
    }
  };
};

// vora/node_modules/@floating-ui/utils/dist/floating-ui.utils.dom.mjs
function hasWindow() {
  return typeof window < "u";
}
function getNodeName(node) {
  return isNode(node) ? (node.nodeName || "").toLowerCase() : "#document";
}
function getWindow(node) {
  var _node$ownerDocument;
  return (node == null || (_node$ownerDocument = node.ownerDocument) == null ? void 0 : _node$ownerDocument.defaultView) || window;
}
function getDocumentElement(node) {
  var _ref;
  return (_ref = (isNode(node) ? node.ownerDocument : node.document) || window.document) == null ? void 0 : _ref.documentElement;
}
function isNode(value) {
  return hasWindow() ? value instanceof Node || value instanceof getWindow(value).Node : !1;
}
function isElement(value) {
  return hasWindow() ? value instanceof Element || value instanceof getWindow(value).Element : !1;
}
function isHTMLElement(value) {
  return hasWindow() ? value instanceof HTMLElement || value instanceof getWindow(value).HTMLElement : !1;
}
function isShadowRoot(value) {
  return !hasWindow() || typeof ShadowRoot > "u" ? !1 : value instanceof ShadowRoot || value instanceof getWindow(value).ShadowRoot;
}
function isOverflowElement(element) {
  let {
    overflow,
    overflowX,
    overflowY,
    display
  } = getComputedStyle2(element);
  return /auto|scroll|overlay|hidden|clip/.test(overflow + overflowY + overflowX) && display !== "inline" && display !== "contents";
}
function isTableElement(element) {
  return /^(table|td|th)$/.test(getNodeName(element));
}
function isTopLayer(element) {
  try {
    if (element.matches(":popover-open"))
      return !0;
  } catch {
  }
  try {
    return element.matches(":modal");
  } catch {
    return !1;
  }
}
var willChangeRe = /transform|translate|scale|rotate|perspective|filter/, containRe = /paint|layout|strict|content/, isNotNone = (value) => !!value && value !== "none", isWebKitValue;
function isContainingBlock(elementOrCss) {
  let css = isElement(elementOrCss) ? getComputedStyle2(elementOrCss) : elementOrCss;
  return isNotNone(css.transform) || isNotNone(css.translate) || isNotNone(css.scale) || isNotNone(css.rotate) || isNotNone(css.perspective) || !isWebKit() && (isNotNone(css.backdropFilter) || isNotNone(css.filter)) || willChangeRe.test(css.willChange || "") || containRe.test(css.contain || "");
}
function getContainingBlock(element) {
  let currentNode = getParentNode(element);
  for (; isHTMLElement(currentNode) && !isLastTraversableNode(currentNode); ) {
    if (isContainingBlock(currentNode))
      return currentNode;
    if (isTopLayer(currentNode))
      return null;
    currentNode = getParentNode(currentNode);
  }
  return null;
}
function isWebKit() {
  return isWebKitValue == null && (isWebKitValue = typeof CSS < "u" && CSS.supports && CSS.supports("-webkit-backdrop-filter", "none")), isWebKitValue;
}
function isLastTraversableNode(node) {
  return /^(html|body|#document)$/.test(getNodeName(node));
}
function getComputedStyle2(element) {
  return getWindow(element).getComputedStyle(element);
}
function getNodeScroll(element) {
  return isElement(element) ? {
    scrollLeft: element.scrollLeft,
    scrollTop: element.scrollTop
  } : {
    scrollLeft: element.scrollX,
    scrollTop: element.scrollY
  };
}
function getParentNode(node) {
  if (getNodeName(node) === "html")
    return node;
  let result = (
    // Step into the shadow DOM of the parent of a slotted node.
    node.assignedSlot || // DOM Element detected.
    node.parentNode || // ShadowRoot detected.
    isShadowRoot(node) && node.host || // Fallback.
    getDocumentElement(node)
  );
  return isShadowRoot(result) ? result.host : result;
}
function getNearestOverflowAncestor(node) {
  let parentNode = getParentNode(node);
  return isLastTraversableNode(parentNode) ? (node.ownerDocument || node).body : isHTMLElement(parentNode) && isOverflowElement(parentNode) ? parentNode : getNearestOverflowAncestor(parentNode);
}
function getOverflowAncestors(node, list, traverseIframes) {
  var _node$ownerDocument2;
  list === void 0 && (list = []), traverseIframes === void 0 && (traverseIframes = !0);
  let scrollableAncestor = getNearestOverflowAncestor(node), isBody = scrollableAncestor === ((_node$ownerDocument2 = node.ownerDocument) == null ? void 0 : _node$ownerDocument2.body), win = getWindow(scrollableAncestor);
  if (isBody) {
    let frameElement = getFrameElement(win);
    return list.concat(win, win.visualViewport || [], isOverflowElement(scrollableAncestor) ? scrollableAncestor : [], frameElement && traverseIframes ? getOverflowAncestors(frameElement) : []);
  } else
    return list.concat(scrollableAncestor, getOverflowAncestors(scrollableAncestor, [], traverseIframes));
}
function getFrameElement(win) {
  return win.parent && Object.getPrototypeOf(win.parent) ? win.frameElement : null;
}

// vora/node_modules/@floating-ui/dom/dist/floating-ui.dom.mjs
function getCssDimensions(element) {
  let css = getComputedStyle2(element), width = parseFloat(css.width) || 0, height = parseFloat(css.height) || 0, hasOffset = isHTMLElement(element), offsetWidth = hasOffset ? element.offsetWidth : width, offsetHeight = hasOffset ? element.offsetHeight : height, shouldFallback = round(width) !== offsetWidth || round(height) !== offsetHeight;
  return shouldFallback && (width = offsetWidth, height = offsetHeight), {
    width,
    height,
    $: shouldFallback
  };
}
function unwrapElement(element) {
  return isElement(element) ? element : element.contextElement;
}
function getScale(element) {
  let domElement = unwrapElement(element);
  if (!isHTMLElement(domElement))
    return createCoords(1);
  let rect = domElement.getBoundingClientRect(), {
    width,
    height,
    $
  } = getCssDimensions(domElement), x = ($ ? round(rect.width) : rect.width) / width, y = ($ ? round(rect.height) : rect.height) / height;
  return (!x || !Number.isFinite(x)) && (x = 1), (!y || !Number.isFinite(y)) && (y = 1), {
    x,
    y
  };
}
var noOffsets = /* @__PURE__ */ createCoords(0);
function getVisualOffsets(element) {
  let win = getWindow(element);
  return !isWebKit() || !win.visualViewport ? noOffsets : {
    x: win.visualViewport.offsetLeft,
    y: win.visualViewport.offsetTop
  };
}
function shouldAddVisualOffsets(element, isFixed, floatingOffsetParent) {
  return isFixed === void 0 && (isFixed = !1), !!floatingOffsetParent && isFixed && floatingOffsetParent === getWindow(element);
}
function getBoundingClientRect(element, includeScale, isFixedStrategy, offsetParent) {
  includeScale === void 0 && (includeScale = !1), isFixedStrategy === void 0 && (isFixedStrategy = !1);
  let clientRect = element.getBoundingClientRect(), domElement = unwrapElement(element), scale = createCoords(1);
  includeScale && (offsetParent ? isElement(offsetParent) && (scale = getScale(offsetParent)) : scale = getScale(element));
  let visualOffsets = shouldAddVisualOffsets(domElement, isFixedStrategy, offsetParent) ? getVisualOffsets(domElement) : createCoords(0), x = (clientRect.left + visualOffsets.x) / scale.x, y = (clientRect.top + visualOffsets.y) / scale.y, width = clientRect.width / scale.x, height = clientRect.height / scale.y;
  if (domElement && offsetParent) {
    let win = getWindow(domElement), offsetWin = isElement(offsetParent) ? getWindow(offsetParent) : offsetParent, currentWin = win, currentIFrame = getFrameElement(currentWin);
    for (; currentIFrame && offsetWin !== currentWin; ) {
      let iframeScale = getScale(currentIFrame), iframeRect = currentIFrame.getBoundingClientRect(), css = getComputedStyle2(currentIFrame), left = iframeRect.left + (currentIFrame.clientLeft + parseFloat(css.paddingLeft)) * iframeScale.x, top = iframeRect.top + (currentIFrame.clientTop + parseFloat(css.paddingTop)) * iframeScale.y;
      x *= iframeScale.x, y *= iframeScale.y, width *= iframeScale.x, height *= iframeScale.y, x += left, y += top, currentWin = getWindow(currentIFrame), currentIFrame = getFrameElement(currentWin);
    }
  }
  return rectToClientRect({
    width,
    height,
    x,
    y
  });
}
function getWindowScrollBarX(element, rect) {
  let leftScroll = getNodeScroll(element).scrollLeft;
  return rect ? rect.left + leftScroll : getBoundingClientRect(getDocumentElement(element)).left + leftScroll;
}
function getHTMLOffset(documentElement, scroll) {
  let htmlRect = documentElement.getBoundingClientRect(), x = htmlRect.left + scroll.scrollLeft - getWindowScrollBarX(documentElement, htmlRect), y = htmlRect.top + scroll.scrollTop;
  return {
    x,
    y
  };
}
function convertOffsetParentRelativeRectToViewportRelativeRect(_ref) {
  let {
    elements,
    rect,
    offsetParent,
    strategy
  } = _ref, isFixed = strategy === "fixed", documentElement = getDocumentElement(offsetParent), topLayer = elements ? isTopLayer(elements.floating) : !1;
  if (offsetParent === documentElement || topLayer && isFixed)
    return rect;
  let scroll = {
    scrollLeft: 0,
    scrollTop: 0
  }, scale = createCoords(1), offsets = createCoords(0), isOffsetParentAnElement = isHTMLElement(offsetParent);
  if ((isOffsetParentAnElement || !isFixed) && ((getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) && (scroll = getNodeScroll(offsetParent)), isOffsetParentAnElement)) {
    let offsetRect = getBoundingClientRect(offsetParent);
    scale = getScale(offsetParent), offsets.x = offsetRect.x + offsetParent.clientLeft, offsets.y = offsetRect.y + offsetParent.clientTop;
  }
  let htmlOffset = documentElement && !isOffsetParentAnElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0);
  return {
    width: rect.width * scale.x,
    height: rect.height * scale.y,
    x: rect.x * scale.x - scroll.scrollLeft * scale.x + offsets.x + htmlOffset.x,
    y: rect.y * scale.y - scroll.scrollTop * scale.y + offsets.y + htmlOffset.y
  };
}
function getClientRects(element) {
  return element.getClientRects ? Array.from(element.getClientRects()) : [];
}
function getDocumentRect(html) {
  let scroll = getNodeScroll(html), body = html.ownerDocument.body, width = max(html.scrollWidth, html.clientWidth, body.scrollWidth, body.clientWidth), height = max(html.scrollHeight, html.clientHeight, body.scrollHeight, body.clientHeight), x = -scroll.scrollLeft + getWindowScrollBarX(html), y = -scroll.scrollTop;
  return getComputedStyle2(body).direction === "rtl" && (x += max(html.clientWidth, body.clientWidth) - width), {
    width,
    height,
    x,
    y
  };
}
var SCROLLBAR_MAX = 25;
function getViewportRect(element, strategy, rootBoundary) {
  rootBoundary === void 0 && (rootBoundary = "viewport");
  let isLayoutViewport = rootBoundary === "layoutViewport", win = getWindow(element), html = getDocumentElement(element), visualViewport = win.visualViewport, width = html.clientWidth, height = html.clientHeight, x = 0, y = 0;
  if (visualViewport) {
    let layoutRelativeClientCoords = !isWebKit() || strategy === "fixed";
    isLayoutViewport ? layoutRelativeClientCoords || (x = -visualViewport.offsetLeft, y = -visualViewport.offsetTop) : (width = visualViewport.width, height = visualViewport.height, layoutRelativeClientCoords && (x = visualViewport.offsetLeft, y = visualViewport.offsetTop));
  }
  if (getWindowScrollBarX(html) <= 0) {
    let doc = html.ownerDocument, body = doc.body, bodyStyles = getComputedStyle(body), bodyMarginInline = doc.compatMode === "CSS1Compat" && parseFloat(bodyStyles.marginLeft) + parseFloat(bodyStyles.marginRight) || 0, reservedWidth = Math.abs(html.clientWidth - body.clientWidth - bodyMarginInline), gutter = getComputedStyle(html).scrollbarGutter === "stable both-edges" ? reservedWidth / 2 : reservedWidth;
    gutter <= SCROLLBAR_MAX && (width -= gutter);
  }
  return {
    width,
    height,
    x,
    y
  };
}
function getInnerBoundingClientRect(element, strategy) {
  let clientRect = getBoundingClientRect(element, !0, strategy === "fixed"), top = clientRect.top + element.clientTop, left = clientRect.left + element.clientLeft, scale = getScale(element), width = element.clientWidth * scale.x, height = element.clientHeight * scale.y, x = left * scale.x, y = top * scale.y;
  return {
    width,
    height,
    x,
    y
  };
}
function getClientRectFromClippingAncestor(element, clippingAncestor, strategy) {
  let rect;
  if (clippingAncestor === "viewport" || clippingAncestor === "layoutViewport")
    rect = getViewportRect(element, strategy, clippingAncestor);
  else if (clippingAncestor === "document")
    rect = getDocumentRect(getDocumentElement(element));
  else if (isElement(clippingAncestor))
    rect = getInnerBoundingClientRect(clippingAncestor, strategy);
  else {
    let visualOffsets = getVisualOffsets(element);
    rect = {
      x: clippingAncestor.x - visualOffsets.x,
      y: clippingAncestor.y - visualOffsets.y,
      width: clippingAncestor.width,
      height: clippingAncestor.height
    };
  }
  return rectToClientRect(rect);
}
function getClippingElementAncestors(element, cache) {
  let cachedResult = cache.get(element);
  if (cachedResult)
    return cachedResult;
  let result = getOverflowAncestors(element, [], !1).filter((el) => isElement(el) && getNodeName(el) !== "body"), lastKeptComputedStyle = null, elementIsFixed = getComputedStyle2(element).position === "fixed", currentNode = elementIsFixed ? getParentNode(element) : element;
  for (; isElement(currentNode) && !isLastTraversableNode(currentNode); ) {
    let computedStyle = getComputedStyle2(currentNode), currentNodeIsContaining = isContainingBlock(currentNode), lastPosition = lastKeptComputedStyle ? lastKeptComputedStyle.position : elementIsFixed ? "fixed" : "";
    !currentNodeIsContaining && (lastPosition === "fixed" || lastPosition === "absolute" && computedStyle.position === "static") ? result = result.filter((ancestor) => ancestor !== currentNode) : lastKeptComputedStyle = computedStyle, currentNode = getParentNode(currentNode);
  }
  return cache.set(element, result), result;
}
function getClippingRect(_ref) {
  let {
    element,
    boundary,
    rootBoundary,
    strategy
  } = _ref, clippingAncestors = [...boundary === "clippingAncestors" ? isTopLayer(element) ? [] : getClippingElementAncestors(element, this._c) : [].concat(boundary), rootBoundary], firstRect = getClientRectFromClippingAncestor(element, clippingAncestors[0], strategy), top = firstRect.top, right = firstRect.right, bottom = firstRect.bottom, left = firstRect.left;
  for (let i = 1; i < clippingAncestors.length; i++) {
    let rect = getClientRectFromClippingAncestor(element, clippingAncestors[i], strategy);
    top = max(rect.top, top), right = min(rect.right, right), bottom = min(rect.bottom, bottom), left = max(rect.left, left);
  }
  return {
    width: right - left,
    height: bottom - top,
    x: left,
    y: top
  };
}
function getDimensions(element) {
  let {
    width,
    height
  } = getCssDimensions(element);
  return {
    width,
    height
  };
}
function getRectRelativeToOffsetParent(element, offsetParent, strategy) {
  let isOffsetParentAnElement = isHTMLElement(offsetParent), documentElement = getDocumentElement(offsetParent), isFixed = strategy === "fixed", rect = getBoundingClientRect(element, !0, isFixed, offsetParent), scroll = {
    scrollLeft: 0,
    scrollTop: 0
  }, offsets = createCoords(0);
  if ((isOffsetParentAnElement || !isFixed) && ((getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) && (scroll = getNodeScroll(offsetParent)), isOffsetParentAnElement)) {
    let offsetRect = getBoundingClientRect(offsetParent, !0, isFixed, offsetParent);
    offsets.x = offsetRect.x + offsetParent.clientLeft, offsets.y = offsetRect.y + offsetParent.clientTop;
  }
  !isOffsetParentAnElement && documentElement && (offsets.x = getWindowScrollBarX(documentElement));
  let htmlOffset = documentElement && !isOffsetParentAnElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0), x = rect.left + scroll.scrollLeft - offsets.x - htmlOffset.x, y = rect.top + scroll.scrollTop - offsets.y - htmlOffset.y;
  return {
    x,
    y,
    width: rect.width,
    height: rect.height
  };
}
function isStaticPositioned(element) {
  return getComputedStyle2(element).position === "static";
}
function getTrueOffsetParent(element, polyfill) {
  if (!isHTMLElement(element) || getComputedStyle2(element).position === "fixed")
    return null;
  if (polyfill)
    return polyfill(element);
  let rawOffsetParent = element.offsetParent;
  return getDocumentElement(element) === rawOffsetParent && (rawOffsetParent = rawOffsetParent.ownerDocument.body), rawOffsetParent;
}
function getOffsetParent(element, polyfill) {
  let win = getWindow(element);
  if (isTopLayer(element))
    return win;
  if (!isHTMLElement(element)) {
    let svgOffsetParent = getParentNode(element);
    for (; svgOffsetParent && !isLastTraversableNode(svgOffsetParent); ) {
      if (isElement(svgOffsetParent) && !isStaticPositioned(svgOffsetParent))
        return svgOffsetParent;
      svgOffsetParent = getParentNode(svgOffsetParent);
    }
    return win;
  }
  let offsetParent = getTrueOffsetParent(element, polyfill);
  for (; offsetParent && isTableElement(offsetParent) && isStaticPositioned(offsetParent); )
    offsetParent = getTrueOffsetParent(offsetParent, polyfill);
  return offsetParent && isLastTraversableNode(offsetParent) && isStaticPositioned(offsetParent) && !isContainingBlock(offsetParent) ? win : offsetParent || getContainingBlock(element) || win;
}
var getElementRects = async function(data) {
  let getOffsetParentFn = this.getOffsetParent || getOffsetParent, getDimensionsFn = this.getDimensions, floatingDimensions = await getDimensionsFn(data.floating);
  return {
    reference: getRectRelativeToOffsetParent(data.reference, await getOffsetParentFn(data.floating), data.strategy),
    floating: {
      x: 0,
      y: 0,
      width: floatingDimensions.width,
      height: floatingDimensions.height
    }
  };
};
function isRTL(element) {
  return getComputedStyle2(element).direction === "rtl";
}
var platform = {
  convertOffsetParentRelativeRectToViewportRelativeRect,
  getDocumentElement,
  getClippingRect,
  getOffsetParent,
  getElementRects,
  getClientRects,
  getDimensions,
  getScale,
  isElement,
  isRTL
};
function rectsAreEqual(a, b) {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
function observeMove(element, onMove, ancestorResize) {
  let io = null, timeoutId, root = getDocumentElement(element);
  function cleanup() {
    var _io;
    clearTimeout(timeoutId), (_io = io) == null || _io.disconnect(), io = null;
  }
  function refresh(skip, threshold) {
    skip === void 0 && (skip = !1), threshold === void 0 && (threshold = 1), cleanup();
    let elementRectForRootMargin = element.getBoundingClientRect(), {
      left,
      top,
      width,
      height
    } = elementRectForRootMargin;
    if (skip || onMove(), !width || !height)
      return;
    let insetTop = floor(top), insetRight = floor(root.clientWidth - (left + width)), insetBottom = floor(root.clientHeight - (top + height)), insetLeft = floor(left), options2 = {
      rootMargin: -insetTop + "px " + -insetRight + "px " + -insetBottom + "px " + -insetLeft + "px",
      threshold: max(0, min(1, threshold)) || 1
    }, isFirstUpdate = !0;
    function handleObserve(entries) {
      let ratio = entries[0].intersectionRatio;
      if (!rectsAreEqual(elementRectForRootMargin, element.getBoundingClientRect()))
        return refresh();
      if (ratio !== threshold) {
        if (!isFirstUpdate)
          return refresh();
        ratio ? refresh(!1, ratio) : timeoutId = setTimeout(() => {
          refresh(!1, 1e-7);
        }, 1e3);
      }
      isFirstUpdate = !1;
    }
    try {
      io = new IntersectionObserver(handleObserve, {
        ...options2,
        // Handle <iframe>s
        root: root.ownerDocument
      });
    } catch {
      io = new IntersectionObserver(handleObserve, options2);
    }
    io.observe(element);
  }
  let win = getWindow(element), handleResize = () => refresh(ancestorResize);
  return win.addEventListener("resize", handleResize), refresh(!0), () => {
    win.removeEventListener("resize", handleResize), cleanup();
  };
}
function autoUpdate(reference, floating, update, options2) {
  options2 === void 0 && (options2 = {});
  let {
    ancestorScroll = !0,
    ancestorResize = !0,
    elementResize = typeof ResizeObserver == "function",
    layoutShift = typeof IntersectionObserver == "function",
    animationFrame = !1
  } = options2, referenceEl = unwrapElement(reference), ancestors = ancestorScroll || ancestorResize ? [...referenceEl ? getOverflowAncestors(referenceEl) : [], ...floating ? getOverflowAncestors(floating) : []] : [];
  ancestors.forEach((ancestor) => {
    ancestorScroll && ancestor.addEventListener("scroll", update), ancestorResize && ancestor.addEventListener("resize", update);
  });
  let cleanupIo = referenceEl && layoutShift ? observeMove(referenceEl, update, ancestorResize) : null, reobserveFrame = -1, resizeObserver = null;
  elementResize && (resizeObserver = new ResizeObserver((_ref) => {
    let [firstEntry] = _ref;
    firstEntry && firstEntry.target === referenceEl && resizeObserver && floating && (resizeObserver.unobserve(floating), cancelAnimationFrame(reobserveFrame), reobserveFrame = requestAnimationFrame(() => {
      var _resizeObserver;
      (_resizeObserver = resizeObserver) == null || _resizeObserver.observe(floating);
    })), update();
  }), referenceEl && !animationFrame && resizeObserver.observe(referenceEl), floating && resizeObserver.observe(floating));
  let frameId, prevRefRect = animationFrame ? getBoundingClientRect(reference) : null;
  animationFrame && frameLoop();
  function frameLoop() {
    let nextRefRect = getBoundingClientRect(reference);
    prevRefRect && !rectsAreEqual(prevRefRect, nextRefRect) && update(), prevRefRect = nextRefRect, frameId = requestAnimationFrame(frameLoop);
  }
  return update(), () => {
    var _resizeObserver2;
    ancestors.forEach((ancestor) => {
      ancestorScroll && ancestor.removeEventListener("scroll", update), ancestorResize && ancestor.removeEventListener("resize", update);
    }), cleanupIo?.(), (_resizeObserver2 = resizeObserver) == null || _resizeObserver2.disconnect(), resizeObserver = null, animationFrame && cancelAnimationFrame(frameId);
  };
}
var offset2 = offset;
var shift2 = shift, flip2 = flip, size2 = size, hide2 = hide, arrow2 = arrow;
var limitShift2 = limitShift, computePosition2 = (reference, floating, options2) => {
  let cache = /* @__PURE__ */ new Map(), mergedOptions = options2 ?? {}, platformWithCache = {
    ...platform,
    ...mergedOptions.platform,
    _c: cache
  };
  return computePosition(reference, floating, {
    ...mergedOptions,
    platform: platformWithCache
  });
};

// vora/node_modules/@floating-ui/react-dom/dist/floating-ui.react-dom.mjs
var React30 = __toESM(require("react"), 1), import_react3 = require("react"), ReactDOM3 = __toESM(require("react-dom"), 1), isClient = typeof document < "u", noop = function() {
}, index = isClient ? import_react3.useLayoutEffect : noop;
function deepEqual(a, b) {
  if (a === b)
    return !0;
  if (typeof a != typeof b)
    return !1;
  if (typeof a == "function" && a.toString() === b.toString())
    return !0;
  let length, i, keys;
  if (a && b && typeof a == "object") {
    if (Array.isArray(a)) {
      if (length = a.length, length !== b.length) return !1;
      for (i = length; i-- !== 0; )
        if (!deepEqual(a[i], b[i]))
          return !1;
      return !0;
    }
    if (keys = Object.keys(a), length = keys.length, length !== Object.keys(b).length)
      return !1;
    for (i = length; i-- !== 0; )
      if (!{}.hasOwnProperty.call(b, keys[i]))
        return !1;
    for (i = length; i-- !== 0; ) {
      let key = keys[i];
      if (!(key === "_owner" && a.$$typeof) && !deepEqual(a[key], b[key]))
        return !1;
    }
    return !0;
  }
  return a !== a && b !== b;
}
function getDPR(element) {
  return typeof window > "u" ? 1 : (element.ownerDocument.defaultView || window).devicePixelRatio || 1;
}
function roundByDPR(element, value) {
  let dpr = getDPR(element);
  return Math.round(value * dpr) / dpr;
}
function useLatestRef(value) {
  let ref = React30.useRef(value);
  return index(() => {
    ref.current = value;
  }), ref;
}
function useFloating(options2) {
  options2 === void 0 && (options2 = {});
  let {
    placement = "bottom",
    strategy = "absolute",
    middleware = [],
    platform: platform2,
    elements: {
      reference: externalReference,
      floating: externalFloating
    } = {},
    transform = !0,
    whileElementsMounted,
    open
  } = options2, [data, setData] = React30.useState({
    x: 0,
    y: 0,
    strategy,
    placement,
    middlewareData: {},
    isPositioned: !1
  }), [latestMiddleware, setLatestMiddleware] = React30.useState(middleware);
  deepEqual(latestMiddleware, middleware) || setLatestMiddleware(middleware);
  let [_reference, _setReference] = React30.useState(null), [_floating, _setFloating] = React30.useState(null), setReference = React30.useCallback((node) => {
    node !== referenceRef.current && (referenceRef.current = node, _setReference(node));
  }, []), setFloating = React30.useCallback((node) => {
    node !== floatingRef.current && (floatingRef.current = node, _setFloating(node));
  }, []), referenceEl = externalReference || _reference, floatingEl = externalFloating || _floating, referenceRef = React30.useRef(null), floatingRef = React30.useRef(null), dataRef = React30.useRef(data), hasWhileElementsMounted = whileElementsMounted != null, whileElementsMountedRef = useLatestRef(whileElementsMounted), platformRef = useLatestRef(platform2), openRef = useLatestRef(open), update = React30.useCallback(() => {
    if (!referenceRef.current || !floatingRef.current)
      return;
    let config = {
      placement,
      strategy,
      middleware: latestMiddleware
    };
    platformRef.current && (config.platform = platformRef.current), computePosition2(referenceRef.current, floatingRef.current, config).then((data2) => {
      let fullData = {
        ...data2,
        // The floating element's position may be recomputed while it's closed
        // but still mounted (such as when transitioning out). To ensure
        // `isPositioned` will be `false` initially on the next open, avoid
        // setting it to `true` when `open === false` (must be specified).
        isPositioned: openRef.current !== !1
      };
      isMountedRef.current && !deepEqual(dataRef.current, fullData) && (dataRef.current = fullData, ReactDOM3.flushSync(() => {
        setData(fullData);
      }));
    });
  }, [latestMiddleware, placement, strategy, platformRef, openRef]);
  index(() => {
    open === !1 && dataRef.current.isPositioned && (dataRef.current.isPositioned = !1, setData((data2) => ({
      ...data2,
      isPositioned: !1
    })));
  }, [open]);
  let isMountedRef = React30.useRef(!1);
  index(() => (isMountedRef.current = !0, () => {
    isMountedRef.current = !1;
  }), []), index(() => {
    if (referenceEl && (referenceRef.current = referenceEl), floatingEl && (floatingRef.current = floatingEl), referenceEl && floatingEl) {
      if (whileElementsMountedRef.current)
        return whileElementsMountedRef.current(referenceEl, floatingEl, update);
      update();
    }
  }, [referenceEl, floatingEl, update, whileElementsMountedRef, hasWhileElementsMounted]);
  let refs = React30.useMemo(() => ({
    reference: referenceRef,
    floating: floatingRef,
    setReference,
    setFloating
  }), [setReference, setFloating]), elements = React30.useMemo(() => ({
    reference: referenceEl,
    floating: floatingEl
  }), [referenceEl, floatingEl]), floatingStyles = React30.useMemo(() => {
    let initialStyles = {
      position: strategy,
      left: 0,
      top: 0
    };
    if (!elements.floating)
      return initialStyles;
    let x = roundByDPR(elements.floating, data.x), y = roundByDPR(elements.floating, data.y);
    return transform ? {
      ...initialStyles,
      transform: "translate(" + x + "px, " + y + "px)",
      ...getDPR(elements.floating) >= 1.5 && {
        willChange: "transform"
      }
    } : {
      position: strategy,
      left: x,
      top: y
    };
  }, [strategy, transform, elements.floating, data.x, data.y]);
  return React30.useMemo(() => ({
    ...data,
    update,
    refs,
    elements,
    floatingStyles
  }), [data, update, refs, elements, floatingStyles]);
}
var arrow$1 = (options2) => {
  function isRef(value) {
    return {}.hasOwnProperty.call(value, "current");
  }
  return {
    name: "arrow",
    options: options2,
    fn(state) {
      let {
        element,
        padding
      } = typeof options2 == "function" ? options2(state) : options2;
      return element && isRef(element) ? element.current != null ? arrow2({
        element: element.current,
        padding
      }).fn(state) : {} : element ? arrow2({
        element,
        padding
      }).fn(state) : {};
    }
  };
}, offset3 = (options2, deps) => {
  let result = offset2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
}, shift3 = (options2, deps) => {
  let result = shift2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
}, limitShift3 = (options2, deps) => ({
  fn: limitShift2(options2).fn,
  options: [options2, deps]
}), flip3 = (options2, deps) => {
  let result = flip2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
}, size3 = (options2, deps) => {
  let result = size2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
};
var hide3 = (options2, deps) => {
  let result = hide2(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
};
var arrow3 = (options2, deps) => {
  let result = arrow$1(options2);
  return {
    name: result.name,
    fn: result.fn,
    options: [options2, deps]
  };
};

// vora/node_modules/@radix-ui/react-arrow/dist/index.mjs
var React31 = __toESM(require("react"), 1);
var import_jsx_runtime11 = require("react/jsx-runtime"), __defProp21 = Object.defineProperty, __name20 = (target, value) => __defProp21(target, "name", { value, configurable: !0 }), Arrow = /* @__PURE__ */ React31.forwardRef(
  /* @__PURE__ */ __name20(function(props, forwardedRef) {
    let { children, width = 10, height = 5, ...arrowProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      Primitive.svg,
      {
        ...arrowProps,
        ref: forwardedRef,
        width,
        height,
        viewBox: "0 0 30 10",
        preserveAspectRatio: "none",
        children: props.asChild ? children : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("polygon", { points: "0,0 30,0 15,10" })
      }
    );
  }, "Arrow")
), Root2 = Arrow;

// vora/node_modules/@radix-ui/react-popper/dist/index.mjs
var import_jsx_runtime12 = require("react/jsx-runtime"), __defProp22 = Object.defineProperty, __name21 = (target, value) => __defProp22(target, "name", { value, configurable: !0 });
var POPPER_NAME = "Popper", [createPopperContext, createPopperScope] = createContextScope(POPPER_NAME), [PopperProvider, usePopperContext] = createPopperContext(POPPER_NAME), Popper = /* @__PURE__ */ __name21((props) => {
  let { __scopePopper, children } = props, [anchor, setAnchor] = React32.useState(null), [placementState, setPlacementState] = React32.useState(void 0);
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    PopperProvider,
    {
      scope: __scopePopper,
      anchor,
      onAnchorChange: setAnchor,
      placementState,
      setPlacementState,
      children
    }
  );
}, "Popper"), ANCHOR_NAME = "PopperAnchor", PopperAnchor = /* @__PURE__ */ React32.forwardRef(
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    let { __scopePopper, virtualRef, ...anchorProps } = props, context = usePopperContext(ANCHOR_NAME, __scopePopper), ref = React32.useRef(null), onAnchorChange = context.onAnchorChange, callbackRef = React32.useCallback(
      (node) => {
        ref.current = node, node && onAnchorChange(node);
      },
      [onAnchorChange]
    ), composedRefs = useComposedRefs(forwardedRef, callbackRef), anchorRef = React32.useRef(null);
    React32.useEffect(() => {
      if (!virtualRef)
        return;
      let previousAnchor = anchorRef.current;
      anchorRef.current = virtualRef.current, previousAnchor !== anchorRef.current && onAnchorChange(anchorRef.current);
    });
    let sideAndAlign = context.placementState && getSideAndAlignFromPlacement(context.placementState), placedSide = sideAndAlign?.[0], placedAlign = sideAndAlign?.[1];
    return virtualRef ? null : /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Primitive.div,
      {
        "data-radix-popper-side": placedSide,
        "data-radix-popper-align": placedAlign,
        ...anchorProps,
        ref: composedRefs
      }
    );
  }, "PopperAnchor")
), CONTENT_NAME2 = "PopperContent", [PopperContentProvider, useContentContext] = createPopperContext(CONTENT_NAME2), PopperContent = /* @__PURE__ */ React32.forwardRef(
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    let {
      __scopePopper,
      side = "bottom",
      sideOffset = 0,
      align = "center",
      alignOffset = 0,
      arrowPadding = 0,
      avoidCollisions = !0,
      collisionBoundary = [],
      collisionPadding: collisionPaddingProp = 0,
      sticky = "partial",
      hideWhenDetached = !1,
      updatePositionStrategy = "optimized",
      onPlaced,
      ...contentProps
    } = props, context = usePopperContext(CONTENT_NAME2, __scopePopper), [content, setContent] = React32.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [arrow4, setArrow] = React32.useState(null), arrowSize = useSize(arrow4), arrowWidth = arrowSize?.width ?? 0, arrowHeight = arrowSize?.height ?? 0, desiredPlacement = side + (align !== "center" ? "-" + align : ""), collisionPadding = typeof collisionPaddingProp == "number" ? collisionPaddingProp : { top: 0, right: 0, bottom: 0, left: 0, ...collisionPaddingProp }, boundary = Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary], hasExplicitBoundaries = boundary.length > 0, detectOverflowOptions = {
      padding: collisionPadding,
      boundary: boundary.filter(isNotNull),
      // with `strategy: 'fixed'`, this is the only way to get it to respect boundaries
      altBoundary: hasExplicitBoundaries
    }, { refs, floatingStyles, placement, isPositioned, middlewareData } = useFloating({
      // default to `fixed` strategy so users don't have to pick and we also avoid focus scroll issues
      strategy: "fixed",
      placement: desiredPlacement,
      whileElementsMounted: /* @__PURE__ */ __name21((...args) => autoUpdate(...args, {
        animationFrame: updatePositionStrategy === "always"
      }), "whileElementsMounted"),
      elements: {
        reference: context.anchor
      },
      middleware: [
        offset3({ mainAxis: sideOffset + arrowHeight, alignmentAxis: alignOffset }),
        avoidCollisions && shift3({
          mainAxis: !0,
          crossAxis: !1,
          limiter: sticky === "partial" ? limitShift3() : void 0,
          ...detectOverflowOptions
        }),
        avoidCollisions && flip3({ ...detectOverflowOptions }),
        size3({
          ...detectOverflowOptions,
          apply: /* @__PURE__ */ __name21(({ elements, rects, availableWidth, availableHeight }) => {
            let { width: anchorWidth, height: anchorHeight } = rects.reference, contentStyle = elements.floating.style;
            contentStyle.setProperty("--radix-popper-available-width", "".concat(availableWidth, "px")), contentStyle.setProperty("--radix-popper-available-height", "".concat(availableHeight, "px")), contentStyle.setProperty("--radix-popper-anchor-width", "".concat(anchorWidth, "px")), contentStyle.setProperty("--radix-popper-anchor-height", "".concat(anchorHeight, "px"));
          }, "apply")
        }),
        arrow4 && arrow3({ element: arrow4, padding: arrowPadding }),
        transformOrigin({ arrowWidth, arrowHeight }),
        hideWhenDetached && hide3({
          strategy: "referenceHidden",
          ...detectOverflowOptions,
          // `hide` detects whether the anchor (reference) is clipped, so when
          // no explicit `collisionBoundary` is set we fall back to Floating
          // UI's default clipping ancestors (e.g. a scrollable menu). This
          // lets an occluded submenu hide once its anchor scrolls out of view
          // (#3237). The collision/size middlewares deliberately keep the
          // viewport-based default to avoid clamping content rendered inside
          // transformed or overflow-clipping portal containers.
          boundary: hasExplicitBoundaries ? detectOverflowOptions.boundary : void 0
        })
      ]
    }), setPlacementState = context.setPlacementState;
    useLayoutEffect2(() => (setPlacementState(placement), () => {
      setPlacementState(void 0);
    }), [placement, setPlacementState]);
    let [placedSide, placedAlign] = getSideAndAlignFromPlacement(placement), handlePlaced = useCallbackRef(onPlaced);
    useLayoutEffect2(() => {
      isPositioned && handlePlaced?.();
    }, [isPositioned, handlePlaced]);
    let arrowX = middlewareData.arrow?.x, arrowY = middlewareData.arrow?.y, cannotCenterArrow = middlewareData.arrow?.centerOffset !== 0, [contentZIndex, setContentZIndex] = React32.useState();
    return useLayoutEffect2(() => {
      content && setContentZIndex(window.getComputedStyle(content).zIndex);
    }, [content]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      "div",
      {
        ref: refs.setFloating,
        "data-radix-popper-content-wrapper": "",
        style: {
          ...floatingStyles,
          transform: isPositioned ? floatingStyles.transform : "translate(0, -200%)",
          // keep off the page when measuring
          minWidth: "max-content",
          zIndex: contentZIndex,
          "--radix-popper-transform-origin": [
            middlewareData.transformOrigin?.x,
            middlewareData.transformOrigin?.y
          ].join(" "),
          // hide the content if using the hide middleware and should be hidden
          // set visibility to hidden and disable pointer events so the UI behaves
          // as if the PopperContent isn't there at all
          ...middlewareData.hide?.referenceHidden && {
            visibility: "hidden",
            pointerEvents: "none"
          }
        },
        dir: props.dir,
        children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
          PopperContentProvider,
          {
            scope: __scopePopper,
            placedSide,
            placedAlign,
            onArrowChange: setArrow,
            arrowX,
            arrowY,
            shouldHideArrow: cannotCenterArrow,
            children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
              Primitive.div,
              {
                "data-side": placedSide,
                "data-align": placedAlign,
                ...contentProps,
                ref: composedRefs,
                style: {
                  ...contentProps.style,
                  // if the PopperContent hasn't been placed yet (not all
                  // measurements done) we prevent animations so that users'
                  // animations don't kick in too early from the wrong sides.
                  animation: isPositioned ? contentProps.style?.animation : "none"
                }
              }
            )
          }
        )
      }
    );
  }, "PopperContent")
), ARROW_NAME = "PopperArrow", OPPOSITE_SIDE = {
  top: "bottom",
  right: "left",
  bottom: "top",
  left: "right"
}, PopperArrow = /* @__PURE__ */ React32.forwardRef(
  /* @__PURE__ */ __name21(function(props, forwardedRef) {
    let { __scopePopper, ...arrowProps } = props, contentContext = useContentContext(ARROW_NAME, __scopePopper), baseSide = OPPOSITE_SIDE[contentContext.placedSide];
    return (
      // we have to use an extra wrapper because `ResizeObserver` (used by `useSize`)
      // doesn't report size as we'd expect on SVG elements.
      // it reports their bounding box which is effectively the largest path inside the SVG.
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
        "span",
        {
          ref: contentContext.onArrowChange,
          style: {
            position: "absolute",
            left: contentContext.arrowX,
            top: contentContext.arrowY,
            [baseSide]: 0,
            transformOrigin: {
              top: "",
              right: "0 0",
              bottom: "center 0",
              left: "100% 0"
            }[contentContext.placedSide],
            transform: {
              top: "translateY(100%)",
              right: "translateY(50%) rotate(90deg) translateX(-50%)",
              bottom: "rotate(180deg)",
              left: "translateY(50%) rotate(-90deg) translateX(50%)"
            }[contentContext.placedSide],
            visibility: contentContext.shouldHideArrow ? "hidden" : void 0
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
            Root2,
            {
              ...arrowProps,
              ref: forwardedRef,
              style: {
                ...arrowProps.style,
                // ensures the element can be measured correctly (mostly for if SVG)
                display: "block"
              }
            }
          )
        }
      )
    );
  }, "PopperArrow")
);
function isNotNull(value) {
  return value !== null;
}
__name21(isNotNull, "isNotNull");
var transformOrigin = /* @__PURE__ */ __name21((options2) => ({
  name: "transformOrigin",
  options: options2,
  fn(data) {
    let { placement, rects, middlewareData } = data, isArrowHidden = middlewareData.arrow?.centerOffset !== 0, arrowWidth = isArrowHidden ? 0 : options2.arrowWidth, arrowHeight = isArrowHidden ? 0 : options2.arrowHeight, [placedSide, placedAlign] = getSideAndAlignFromPlacement(placement), noArrowAlign = { start: "0%", center: "50%", end: "100%" }[placedAlign], arrowXCenter = (middlewareData.arrow?.x ?? 0) + arrowWidth / 2, arrowYCenter = (middlewareData.arrow?.y ?? 0) + arrowHeight / 2, x = "", y = "";
    return placedSide === "bottom" ? (x = isArrowHidden ? noArrowAlign : "".concat(arrowXCenter, "px"), y = "".concat(-arrowHeight, "px")) : placedSide === "top" ? (x = isArrowHidden ? noArrowAlign : "".concat(arrowXCenter, "px"), y = "".concat(rects.floating.height + arrowHeight, "px")) : placedSide === "right" ? (x = "".concat(-arrowHeight, "px"), y = isArrowHidden ? noArrowAlign : "".concat(arrowYCenter, "px")) : placedSide === "left" && (x = "".concat(rects.floating.width + arrowHeight, "px"), y = isArrowHidden ? noArrowAlign : "".concat(arrowYCenter, "px")), { data: { x, y } };
  }
}), "transformOrigin");
function getSideAndAlignFromPlacement(placement) {
  let [side, align = "center"] = placement.split("-");
  return [side, align];
}
__name21(getSideAndAlignFromPlacement, "getSideAndAlignFromPlacement");
var Root22 = Popper, Anchor = PopperAnchor, Content = PopperContent, Arrow3 = PopperArrow;

// vora/node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var React34 = __toESM(require("react"), 1);

// vora/node_modules/@radix-ui/react-use-is-hydrated/dist/index.mjs
var React210 = __toESM(require("react"), 1), React33 = __toESM(require("react"), 1), __defProp23 = Object.defineProperty, __name22 = (target, value) => __defProp23(target, "name", { value, configurable: !0 }), _isHydrated = !1;
function useIsHydrated() {
  let [isHydrated, setIsHydrated] = React33.useState(_isHydrated);
  return React33.useEffect(() => {
    _isHydrated || (_isHydrated = !0, setIsHydrated(!0));
  }, []), isHydrated;
}
__name22(useIsHydrated, "useIsHydrated");
var useReactSyncExternalStore = React210[" useSyncExternalStore ".trim().toString()];
function subscribe() {
  return () => {
  };
}
__name22(subscribe, "subscribe");
function useIsHydratedModern() {
  return useReactSyncExternalStore(
    subscribe,
    () => !0,
    () => !1
  );
}
__name22(useIsHydratedModern, "useIsHydratedModern");
var useIsHydrated2 = typeof useReactSyncExternalStore == "function" ? useIsHydratedModern : useIsHydrated;

// vora/node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var import_jsx_runtime13 = require("react/jsx-runtime"), __defProp24 = Object.defineProperty, __name23 = (target, value) => __defProp24(target, "name", { value, configurable: !0 }), ENTRY_FOCUS = "rovingFocusGroup.onEntryFocus", EVENT_OPTIONS2 = { bubbles: !1, cancelable: !0 }, GROUP_NAME = "RovingFocusGroup", [Collection, useCollection, createCollectionScope] = createCollection(GROUP_NAME), [createRovingFocusGroupContext, createRovingFocusGroupScope] = createContextScope(
  GROUP_NAME,
  [createCollectionScope]
), [RovingFocusProvider, useRovingFocusContext] = createRovingFocusGroupContext(GROUP_NAME), RovingFocusGroup = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Provider, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Slot, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(RovingFocusGroupImpl, { ...props, ref: forwardedRef }) }) });
  }, "RovingFocusGroup")
), RovingFocusGroupImpl = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name23(function(props, forwardedRef) {
  let {
    __scopeRovingFocusGroup,
    orientation,
    loop = !1,
    dir,
    currentTabStopId: currentTabStopIdProp,
    defaultCurrentTabStopId,
    onCurrentTabStopIdChange,
    onEntryFocus,
    preventScrollOnEntryFocus = !1,
    ...groupProps
  } = props, ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), direction = useDirection(dir), [currentTabStopId, setCurrentTabStopId] = useControllableState({
    prop: currentTabStopIdProp,
    defaultProp: defaultCurrentTabStopId ?? null,
    onChange: onCurrentTabStopIdChange,
    caller: GROUP_NAME
  }), [isTabbingBackOut, setIsTabbingBackOut] = React34.useState(!1), handleEntryFocus = useCallbackRef(onEntryFocus), getItems = useCollection(__scopeRovingFocusGroup), isClickFocusRef = React34.useRef(!1), [focusableItemsCount, setFocusableItemsCount] = React34.useState(0);
  return React34.useEffect(() => {
    let node = ref.current;
    if (node)
      return node.addEventListener(ENTRY_FOCUS, handleEntryFocus), () => node.removeEventListener(ENTRY_FOCUS, handleEntryFocus);
  }, [handleEntryFocus]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    RovingFocusProvider,
    {
      scope: __scopeRovingFocusGroup,
      orientation,
      dir: direction,
      loop,
      currentTabStopId,
      onItemFocus: React34.useCallback(
        (tabStopId) => setCurrentTabStopId(tabStopId),
        [setCurrentTabStopId]
      ),
      onItemShiftTab: React34.useCallback(() => setIsTabbingBackOut(!0), []),
      onFocusableItemAdd: React34.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount + 1),
        []
      ),
      onFocusableItemRemove: React34.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount - 1),
        []
      ),
      children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
        Primitive.div,
        {
          tabIndex: isTabbingBackOut || focusableItemsCount === 0 ? -1 : 0,
          "data-orientation": orientation,
          ...groupProps,
          ref: composedRefs,
          style: { outline: "none", ...props.style },
          onMouseDown: composeEventHandlers(props.onMouseDown, () => {
            isClickFocusRef.current = !0;
          }),
          onFocus: composeEventHandlers(props.onFocus, (event) => {
            let isKeyboardFocus = !isClickFocusRef.current;
            if (event.target === event.currentTarget && isKeyboardFocus && !isTabbingBackOut) {
              let entryFocusEvent = new CustomEvent(ENTRY_FOCUS, EVENT_OPTIONS2);
              if (event.currentTarget.dispatchEvent(entryFocusEvent), !entryFocusEvent.defaultPrevented) {
                let items = getItems().filter((item) => item.focusable), activeItem = items.find((item) => item.active), currentItem = items.find((item) => item.id === currentTabStopId), candidateNodes = [activeItem, currentItem, ...items].filter(
                  Boolean
                ).map((item) => item.ref.current);
                focusFirst2(candidateNodes, preventScrollOnEntryFocus);
              }
            }
            isClickFocusRef.current = !1;
          }),
          onBlur: composeEventHandlers(props.onBlur, () => setIsTabbingBackOut(!1))
        }
      )
    }
  );
}, "RovingFocusGroupImpl")), ITEM_NAME = "RovingFocusGroupItem", RovingFocusGroupItem = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let {
      __scopeRovingFocusGroup,
      focusable = !0,
      active = !1,
      tabStopId,
      children,
      ...itemProps
    } = props, autoId = useId(), id = tabStopId || autoId, context = useRovingFocusContext(ITEM_NAME, __scopeRovingFocusGroup), isCurrentTabStop = context.currentTabStopId === id, getItems = useCollection(__scopeRovingFocusGroup), { onFocusableItemAdd, onFocusableItemRemove, currentTabStopId } = context, isHydrated = useIsHydrated2();
    return useLayoutEffect2(() => {
      if (!(!isHydrated || !focusable))
        return onFocusableItemAdd(), () => onFocusableItemRemove();
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), React34.useEffect(() => {
      if (!(isHydrated || !focusable))
        return onFocusableItemAdd(), () => onFocusableItemRemove();
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Collection.ItemSlot,
      {
        scope: __scopeRovingFocusGroup,
        id,
        focusable,
        active,
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          Primitive.span,
          {
            tabIndex: isCurrentTabStop ? 0 : -1,
            "data-orientation": context.orientation,
            ...itemProps,
            ref: forwardedRef,
            onMouseDown: composeEventHandlers(props.onMouseDown, (event) => {
              focusable ? context.onItemFocus(id) : event.preventDefault();
            }),
            onFocus: composeEventHandlers(props.onFocus, () => context.onItemFocus(id)),
            onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
              if (event.key === "Tab" && event.shiftKey) {
                context.onItemShiftTab();
                return;
              }
              if (event.target !== event.currentTarget) return;
              let focusIntent = getFocusIntent(event, context.orientation, context.dir);
              if (focusIntent !== void 0) {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                event.preventDefault();
                let candidateNodes = getItems().filter((item) => item.focusable).map((item) => item.ref.current);
                if (focusIntent === "last") candidateNodes.reverse();
                else if (focusIntent === "prev" || focusIntent === "next") {
                  focusIntent === "prev" && candidateNodes.reverse();
                  let currentIndex = candidateNodes.indexOf(event.currentTarget);
                  candidateNodes = context.loop ? wrapArray(candidateNodes, currentIndex + 1) : candidateNodes.slice(currentIndex + 1);
                }
                setTimeout(() => focusFirst2(candidateNodes));
              }
            }),
            children: typeof children == "function" ? children({ isCurrentTabStop, hasTabStop: currentTabStopId != null }) : children
          }
        )
      }
    );
  }, "RovingFocusGroupItem")
), MAP_KEY_TO_FOCUS_INTENT = {
  ArrowLeft: "prev",
  ArrowUp: "prev",
  ArrowRight: "next",
  ArrowDown: "next",
  PageUp: "first",
  Home: "first",
  PageDown: "last",
  End: "last"
};
function getDirectionAwareKey(key, dir) {
  return dir !== "rtl" ? key : key === "ArrowLeft" ? "ArrowRight" : key === "ArrowRight" ? "ArrowLeft" : key;
}
__name23(getDirectionAwareKey, "getDirectionAwareKey");
function getFocusIntent(event, orientation, dir) {
  let key = getDirectionAwareKey(event.key, dir);
  if (!(orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(key)) && !(orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(key)))
    return MAP_KEY_TO_FOCUS_INTENT[key];
}
__name23(getFocusIntent, "getFocusIntent");
function focusFirst2(candidates, preventScroll = !1) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus({ preventScroll }), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name23(focusFirst2, "focusFirst");
function wrapArray(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name23(wrapArray, "wrapArray");
var Root3 = RovingFocusGroup, Item = RovingFocusGroupItem;

// vora/node_modules/@radix-ui/react-menu/dist/index.mjs
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 }), SELECTION_KEYS = ["Enter", " "], FIRST_KEYS = ["ArrowDown", "PageUp", "Home"], LAST_KEYS = ["ArrowUp", "PageDown", "End"], FIRST_LAST_KEYS = [...FIRST_KEYS, ...LAST_KEYS], SUB_OPEN_KEYS = {
  ltr: [...SELECTION_KEYS, "ArrowRight"],
  rtl: [...SELECTION_KEYS, "ArrowLeft"]
}, SUB_CLOSE_KEYS = {
  ltr: ["ArrowLeft"],
  rtl: ["ArrowRight"]
}, MENU_NAME = "Menu", [Collection2, useCollection2, createCollectionScope2] = createCollection(MENU_NAME), [createMenuContext, createMenuScope] = createContextScope(MENU_NAME, [
  createCollectionScope2,
  createPopperScope,
  createRovingFocusGroupScope
]), usePopperScope = createPopperScope(), useRovingFocusGroupScope = createRovingFocusGroupScope(), [MenuProvider, useMenuContext] = createMenuContext(MENU_NAME), [MenuRootProvider, useMenuRootContext] = createMenuContext(MENU_NAME), Menu = /* @__PURE__ */ __name24((props) => {
  let { __scopeMenu, open = !1, children, dir, onOpenChange, modal = !0 } = props, popperScope = usePopperScope(__scopeMenu), [content, setContent] = React35.useState(null), isUsingKeyboardRef = React35.useRef(!1), handleOpenChange = useCallbackRef(onOpenChange), direction = useDirection(dir);
  return React35.useEffect(() => {
    let handleKeyDown = /* @__PURE__ */ __name24(() => {
      isUsingKeyboardRef.current = !0, document.addEventListener("pointerdown", handlePointer, { capture: !0, once: !0 }), document.addEventListener("pointermove", handlePointer, { capture: !0, once: !0 });
    }, "handleKeyDown"), handlePointer = /* @__PURE__ */ __name24(() => isUsingKeyboardRef.current = !1, "handlePointer");
    return document.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => {
      document.removeEventListener("keydown", handleKeyDown, { capture: !0 }), document.removeEventListener("pointerdown", handlePointer, { capture: !0 }), document.removeEventListener("pointermove", handlePointer, { capture: !0 });
    };
  }, []), React35.useEffect(() => {
    if (!open)
      return;
    let handleBlur = /* @__PURE__ */ __name24(() => handleOpenChange(!1), "handleBlur");
    return window.addEventListener("blur", handleBlur), () => window.removeEventListener("blur", handleBlur);
  }, [open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
        MenuRootProvider,
        {
          scope: __scopeMenu,
          onClose: React35.useCallback(() => handleOpenChange(!1), [handleOpenChange]),
          isUsingKeyboardRef,
          dir: direction,
          modal,
          children
        }
      )
    }
  ) });
}, "Menu"), MenuAnchor = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...anchorProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "MenuAnchor")
), PORTAL_NAME2 = "MenuPortal", [PortalProvider2, usePortalContext2] = createMenuContext(PORTAL_NAME2, {
  forceMount: void 0
}), MenuPortal = /* @__PURE__ */ __name24((props) => {
  let { __scopeMenu, forceMount, children, container } = props, context = useMenuContext(PORTAL_NAME2, __scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PortalProvider2, { scope: __scopeMenu, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "MenuPortal"), CONTENT_NAME3 = "MenuContent", [MenuContentProvider, useMenuContentContext] = createMenuContext(CONTENT_NAME3), MenuContent = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeMenu), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useMenuContext(CONTENT_NAME3, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME3, props.__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: rootContext.modal ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuRootContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuRootContentNonModal, { ...contentProps, ref: forwardedRef }) }) }) });
  }, "MenuContent")
), MenuRootContentModal = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let context = useMenuContext(CONTENT_NAME3, props.__scopeMenu), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return React35.useEffect(() => {
      let content = ref.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuContentImpl,
      {
        ...props,
        ref: composedRefs,
        trapFocus: context.open,
        disableOutsidePointerEvents: context.open,
        disableOutsideScroll: !0,
        onFocusOutside: composeEventHandlers(
          props.onFocusOutside,
          (event) => event.preventDefault(),
          { checkForDefaultPrevented: !1 }
        ),
        onDismiss: () => context.onOpenChange(!1)
      }
    );
  }, "MenuRootContentModal")
), MenuRootContentNonModal = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let context = useMenuContext(CONTENT_NAME3, props.__scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    MenuContentImpl,
    {
      ...props,
      ref: forwardedRef,
      trapFocus: !1,
      disableOutsidePointerEvents: !1,
      disableOutsideScroll: !1,
      onDismiss: () => context.onOpenChange(!1)
    }
  );
}, "MenuRootContentNonModal")), Slot2 = createSlot("MenuContent.ScrollLock"), MenuContentImpl = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let {
      __scopeMenu,
      loop = !1,
      trapFocus,
      onOpenAutoFocus,
      onCloseAutoFocus,
      disableOutsidePointerEvents,
      onEntryFocus,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      disableOutsideScroll,
      ...contentProps
    } = props, context = useMenuContext(CONTENT_NAME3, __scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME3, __scopeMenu), popperScope = usePopperScope(__scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), getItems = useCollection2(__scopeMenu), [currentItemId, setCurrentItemId] = React35.useState(null), contentRef = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef, context.onContentChange), timerRef = React35.useRef(0), searchRef = React35.useRef(""), pointerGraceTimerRef = React35.useRef(0), pointerGraceIntentRef = React35.useRef(null), pointerDirRef = React35.useRef("right"), lastPointerXRef = React35.useRef(0), ScrollLockWrapper = disableOutsideScroll ? Combination_default : React35.Fragment, scrollLockWrapperProps = disableOutsideScroll ? { as: Slot2, allowPinchZoom: !0 } : void 0, handleTypeaheadSearch = /* @__PURE__ */ __name24((key) => {
      let search = searchRef.current + key, items = getItems().filter((item) => !item.disabled), currentItem = document.activeElement, currentMatch = items.find((item) => item.ref.current === currentItem)?.textValue, values = items.map((item) => item.textValue), nextMatch = getNextMatch(values, search, currentMatch), newItem = items.find((item) => item.textValue === nextMatch)?.ref.current;
      (/* @__PURE__ */ __name24((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search), newItem && setTimeout(() => newItem.focus());
    }, "handleTypeaheadSearch");
    React35.useEffect(() => () => window.clearTimeout(timerRef.current), []), useFocusGuards();
    let isPointerMovingToSubmenu = React35.useCallback((event) => pointerDirRef.current === pointerGraceIntentRef.current?.side && isPointerInGraceArea(event, pointerGraceIntentRef.current?.area), []);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuContentProvider,
      {
        scope: __scopeMenu,
        searchRef,
        onItemEnter: React35.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        onItemLeave: React35.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) || (contentRef.current?.focus(), setCurrentItemId(null));
          },
          [isPointerMovingToSubmenu]
        ),
        onTriggerLeave: React35.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        pointerGraceTimerRef,
        onPointerGraceIntentChange: React35.useCallback((intent) => {
          pointerGraceIntentRef.current = intent;
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ScrollLockWrapper, { ...scrollLockWrapperProps, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          FocusScope,
          {
            asChild: !0,
            trapped: trapFocus,
            onMountAutoFocus: composeEventHandlers(onOpenAutoFocus, (event) => {
              event.preventDefault(), contentRef.current?.focus({ preventScroll: !0 });
            }),
            onUnmountAutoFocus: onCloseAutoFocus,
            children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside,
                onInteractOutside,
                onDismiss,
                children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                  Root3,
                  {
                    asChild: !0,
                    ...rovingFocusGroupScope,
                    dir: rootContext.dir,
                    orientation: "vertical",
                    loop,
                    currentTabStopId: currentItemId,
                    onCurrentTabStopIdChange: setCurrentItemId,
                    onEntryFocus: composeEventHandlers(onEntryFocus, (event) => {
                      rootContext.isUsingKeyboardRef.current || event.preventDefault();
                    }),
                    preventScrollOnEntryFocus: !0,
                    children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
                      Content,
                      {
                        role: "menu",
                        "aria-orientation": "vertical",
                        "data-state": getOpenState(context.open),
                        "data-radix-menu-content": "",
                        dir: rootContext.dir,
                        ...popperScope,
                        ...contentProps,
                        ref: composedRefs,
                        style: { outline: "none", ...contentProps.style },
                        onKeyDown: composeEventHandlers(contentProps.onKeyDown, (event) => {
                          let isKeyDownInside = event.target.closest("[data-radix-menu-content]") === event.currentTarget, isModifierKey = event.ctrlKey || event.altKey || event.metaKey, isCharacterKey = event.key.length === 1;
                          isKeyDownInside && (event.key === "Tab" && event.preventDefault(), !isModifierKey && isCharacterKey && handleTypeaheadSearch(event.key));
                          let content = contentRef.current;
                          if (event.target !== content || !FIRST_LAST_KEYS.includes(event.key)) return;
                          event.preventDefault();
                          let candidateNodes = getItems().filter((item) => !item.disabled).map((item) => item.ref.current);
                          LAST_KEYS.includes(event.key) && candidateNodes.reverse(), focusFirst3(candidateNodes);
                        }),
                        onBlur: composeEventHandlers(props.onBlur, (event) => {
                          event.currentTarget.contains(event.target) || (window.clearTimeout(timerRef.current), searchRef.current = "");
                        }),
                        onPointerMove: composeEventHandlers(
                          props.onPointerMove,
                          whenMouse((event) => {
                            let target = event.target, pointerXHasChanged = lastPointerXRef.current !== event.clientX;
                            if (event.currentTarget.contains(target) && pointerXHasChanged) {
                              let newDir = event.clientX > lastPointerXRef.current ? "right" : "left";
                              pointerDirRef.current = newDir, lastPointerXRef.current = event.clientX;
                            }
                          })
                        )
                      }
                    )
                  }
                )
              }
            )
          }
        ) })
      }
    );
  }, "MenuContentImpl")
), MenuGroup = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...groupProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { role: "group", ...groupProps, ref: forwardedRef });
  }, "MenuGroup")
), MenuLabel = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...labelProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { ...labelProps, ref: forwardedRef });
  }, "MenuLabel")
), ITEM_NAME2 = "MenuItem", ITEM_SELECT = "menu.itemSelect", MenuItem = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { disabled = !1, onSelect, ...itemProps } = props, ref = React35.useRef(null), rootContext = useMenuRootContext(ITEM_NAME2, props.__scopeMenu), contentContext = useMenuContentContext(ITEM_NAME2, props.__scopeMenu), composedRefs = useComposedRefs(forwardedRef, ref), isPointerDownRef = React35.useRef(!1), handleSelect = /* @__PURE__ */ __name24(() => {
      let menuItem = ref.current;
      if (!disabled && menuItem) {
        let itemSelectEvent = new CustomEvent(ITEM_SELECT, { bubbles: !0, cancelable: !0 });
        menuItem.addEventListener(ITEM_SELECT, (event) => onSelect?.(event), { once: !0 }), dispatchDiscreteCustomEvent(menuItem, itemSelectEvent), itemSelectEvent.defaultPrevented ? isPointerDownRef.current = !1 : rootContext.onClose();
      }
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuItemImpl,
      {
        ...itemProps,
        ref: composedRefs,
        disabled,
        onClick: composeEventHandlers(props.onClick, handleSelect),
        onPointerDown: (event) => {
          props.onPointerDown?.(event), isPointerDownRef.current = !0;
        },
        onPointerUp: composeEventHandlers(props.onPointerUp, (event) => {
          isPointerDownRef.current || event.currentTarget?.click();
        }),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          disabled || event.target !== event.currentTarget || contentContext.searchRef.current !== "" && event.key === " " || SELECTION_KEYS.includes(event.key) && (event.currentTarget.click(), event.preventDefault());
        })
      }
    );
  }, "MenuItem")
), MenuItemImpl = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, disabled = !1, textValue, ...itemProps } = props, contentContext = useMenuContentContext(ITEM_NAME2, __scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [isFocused, setIsFocused] = React35.useState(!1), [textContent, setTextContent] = React35.useState("");
    return React35.useEffect(() => {
      let menuItem = ref.current;
      menuItem && setTextContent((menuItem.textContent ?? "").trim());
    }, [itemProps.children]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Collection2.ItemSlot,
      {
        scope: __scopeMenu,
        disabled,
        textValue: textValue ?? textContent,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Item, { asChild: !0, ...rovingFocusGroupScope, focusable: !disabled, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          Primitive.div,
          {
            role: "menuitem",
            "data-highlighted": isFocused ? "" : void 0,
            "aria-disabled": disabled || void 0,
            "data-disabled": disabled ? "" : void 0,
            ...itemProps,
            ref: composedRefs,
            onPointerMove: composeEventHandlers(
              props.onPointerMove,
              whenMouse((event) => {
                disabled ? contentContext.onItemLeave(event) : (contentContext.onItemEnter(event), event.defaultPrevented || event.currentTarget.focus({ preventScroll: !0 }));
              })
            ),
            onPointerLeave: composeEventHandlers(
              props.onPointerLeave,
              whenMouse((event) => contentContext.onItemLeave(event))
            ),
            onFocus: composeEventHandlers(props.onFocus, () => setIsFocused(!0)),
            onBlur: composeEventHandlers(props.onBlur, () => setIsFocused(!1))
          }
        ) })
      }
    );
  }, "MenuItemImpl")
), MenuCheckboxItem = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { checked = !1, onCheckedChange, ...checkboxItemProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuItem,
      {
        role: "menuitemcheckbox",
        "aria-checked": isIndeterminate(checked) ? "mixed" : checked,
        ...checkboxItemProps,
        ref: forwardedRef,
        "data-state": getCheckedState(checked),
        onSelect: composeEventHandlers(
          checkboxItemProps.onSelect,
          () => onCheckedChange?.(isIndeterminate(checked) ? !0 : !checked),
          { checkForDefaultPrevented: !1 }
        )
      }
    ) });
  }, "MenuCheckboxItem")
), RADIO_GROUP_NAME = "MenuRadioGroup", [RadioGroupProvider, useRadioGroupContext] = createMenuContext(
  RADIO_GROUP_NAME,
  { value: void 0, onValueChange: /* @__PURE__ */ __name24(() => {
  }, "onValueChange") }
), MenuRadioGroup = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { value, onValueChange, ...groupProps } = props, handleValueChange = useCallbackRef(onValueChange);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(RadioGroupProvider, { scope: props.__scopeMenu, value, onValueChange: handleValueChange, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuGroup, { ...groupProps, ref: forwardedRef }) });
  }, "MenuRadioGroup")
), RADIO_ITEM_NAME = "MenuRadioItem", MenuRadioItem = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { value, ...radioItemProps } = props, context = useRadioGroupContext(RADIO_ITEM_NAME, props.__scopeMenu), checked = value === context.value;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuItem,
      {
        role: "menuitemradio",
        "aria-checked": checked,
        ...radioItemProps,
        ref: forwardedRef,
        "data-state": getCheckedState(checked),
        onSelect: composeEventHandlers(
          radioItemProps.onSelect,
          () => context.onValueChange?.(value),
          { checkForDefaultPrevented: !1 }
        )
      }
    ) });
  }, "MenuRadioItem")
), ITEM_INDICATOR_NAME = "MenuItemIndicator", [ItemIndicatorProvider, useItemIndicatorContext] = createMenuContext(
  ITEM_INDICATOR_NAME,
  { checked: !1 }
), MenuItemIndicator = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, forceMount, ...itemIndicatorProps } = props, indicatorContext = useItemIndicatorContext(ITEM_INDICATOR_NAME, __scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Presence,
      {
        present: forceMount || isIndeterminate(indicatorContext.checked) || indicatorContext.checked === !0,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          Primitive.span,
          {
            ...itemIndicatorProps,
            ref: forwardedRef,
            "data-state": getCheckedState(indicatorContext.checked)
          }
        )
      }
    );
  }, "MenuItemIndicator")
), MenuSeparator = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.div,
      {
        role: "separator",
        "aria-orientation": "horizontal",
        ...separatorProps,
        ref: forwardedRef
      }
    );
  }, "MenuSeparator")
), MenuArrow = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeMenu, ...arrowProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "MenuArrow")
), SUB_NAME = "MenuSub", [MenuSubProvider, useMenuSubContext] = createMenuContext(SUB_NAME), MenuSub = /* @__PURE__ */ __name24((props) => {
  let { __scopeMenu, children, open = !1, onOpenChange } = props, parentMenuContext = useMenuContext(SUB_NAME, __scopeMenu), popperScope = usePopperScope(__scopeMenu), [trigger, setTrigger] = React35.useState(null), [content, setContent] = React35.useState(null), handleOpenChange = useCallbackRef(onOpenChange);
  return React35.useEffect(() => (parentMenuContext.open === !1 && handleOpenChange(!1), () => handleOpenChange(!1)), [parentMenuContext.open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
        MenuSubProvider,
        {
          scope: __scopeMenu,
          contentId: useId(),
          triggerId: useId(),
          trigger,
          onTriggerChange: setTrigger,
          children
        }
      )
    }
  ) });
}, "MenuSub"), SUB_TRIGGER_NAME = "MenuSubTrigger", MenuSubTrigger = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let context = useMenuContext(SUB_TRIGGER_NAME, props.__scopeMenu), rootContext = useMenuRootContext(SUB_TRIGGER_NAME, props.__scopeMenu), subContext = useMenuSubContext(SUB_TRIGGER_NAME, props.__scopeMenu), contentContext = useMenuContentContext(SUB_TRIGGER_NAME, props.__scopeMenu), openTimerRef = React35.useRef(null), { pointerGraceTimerRef, onPointerGraceIntentChange } = contentContext, scope = { __scopeMenu: props.__scopeMenu }, clearOpenTimer = React35.useCallback(() => {
      openTimerRef.current && window.clearTimeout(openTimerRef.current), openTimerRef.current = null;
    }, []);
    React35.useEffect(() => clearOpenTimer, [clearOpenTimer]), React35.useEffect(() => {
      let pointerGraceTimer = pointerGraceTimerRef.current;
      return () => {
        window.clearTimeout(pointerGraceTimer), onPointerGraceIntentChange(null);
      };
    }, [pointerGraceTimerRef, onPointerGraceIntentChange]);
    let composedRefs = useComposedRefs(forwardedRef, subContext.onTriggerChange);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(MenuAnchor, { asChild: !0, ...scope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuItemImpl,
      {
        id: subContext.triggerId,
        "aria-haspopup": "menu",
        "aria-expanded": context.open,
        "aria-controls": context.open ? subContext.contentId : void 0,
        "data-state": getOpenState(context.open),
        ...props,
        ref: composedRefs,
        onClick: (event) => {
          props.onClick?.(event), !(props.disabled || event.defaultPrevented) && (event.currentTarget.focus(), context.open || context.onOpenChange(!0));
        },
        onPointerMove: composeEventHandlers(
          props.onPointerMove,
          whenMouse((event) => {
            contentContext.onItemEnter(event), !event.defaultPrevented && !props.disabled && !context.open && !openTimerRef.current && (contentContext.onPointerGraceIntentChange(null), openTimerRef.current = window.setTimeout(() => {
              context.onOpenChange(!0), clearOpenTimer();
            }, 100));
          })
        ),
        onPointerLeave: composeEventHandlers(
          props.onPointerLeave,
          whenMouse((event) => {
            clearOpenTimer();
            let contentRect = context.content?.getBoundingClientRect();
            if (contentRect) {
              let side = context.content?.dataset.side, rightSide = side === "right", bleed = rightSide ? -5 : 5, contentNearEdge = contentRect[rightSide ? "left" : "right"], contentFarEdge = contentRect[rightSide ? "right" : "left"];
              contentContext.onPointerGraceIntentChange({
                area: [
                  // Apply a bleed on clientX to ensure that our exit point is
                  // consistently within polygon bounds
                  { x: event.clientX + bleed, y: event.clientY },
                  { x: contentNearEdge, y: contentRect.top },
                  { x: contentFarEdge, y: contentRect.top },
                  { x: contentFarEdge, y: contentRect.bottom },
                  { x: contentNearEdge, y: contentRect.bottom }
                ],
                side
              }), window.clearTimeout(pointerGraceTimerRef.current), pointerGraceTimerRef.current = window.setTimeout(
                () => contentContext.onPointerGraceIntentChange(null),
                300
              );
            } else {
              if (contentContext.onTriggerLeave(event), event.defaultPrevented) return;
              contentContext.onPointerGraceIntentChange(null);
            }
          })
        ),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          props.disabled || event.target !== event.currentTarget || contentContext.searchRef.current !== "" && event.key === " " || SUB_OPEN_KEYS[rootContext.dir].includes(event.key) && (context.onOpenChange(!0), context.content?.focus(), event.preventDefault());
        })
      }
    ) });
  }, "MenuSubTrigger")
), SUB_CONTENT_NAME = "MenuSubContent", MenuSubContent = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeMenu), { forceMount = portalContext.forceMount, align = "start", ...subContentProps } = props, context = useMenuContext(CONTENT_NAME3, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME3, props.__scopeMenu), subContext = useMenuSubContext(SUB_CONTENT_NAME, props.__scopeMenu), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      MenuContentImpl,
      {
        id: subContext.contentId,
        "aria-labelledby": subContext.triggerId,
        ...subContentProps,
        ref: composedRefs,
        align,
        side: rootContext.dir === "rtl" ? "left" : "right",
        disableOutsidePointerEvents: !1,
        disableOutsideScroll: !1,
        trapFocus: !1,
        onOpenAutoFocus: (event) => {
          rootContext.isUsingKeyboardRef.current && ref.current?.focus(), event.preventDefault();
        },
        onCloseAutoFocus: (event) => event.preventDefault(),
        onFocusOutside: composeEventHandlers(props.onFocusOutside, (event) => {
          event.target !== subContext.trigger && context.onOpenChange(!1);
        }),
        onEscapeKeyDown: composeEventHandlers(props.onEscapeKeyDown, (event) => {
          rootContext.onClose(), event.preventDefault();
        }),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          let isKeyDownInside = event.currentTarget.contains(event.target), isCloseKey = SUB_CLOSE_KEYS[rootContext.dir].includes(event.key);
          isKeyDownInside && isCloseKey && (context.onOpenChange(!1), subContext.trigger?.focus(), event.preventDefault());
        })
      }
    ) }) }) });
  }, "MenuSubContent")
);
function getOpenState(open) {
  return open ? "open" : "closed";
}
__name24(getOpenState, "getOpenState");
function isIndeterminate(checked) {
  return checked === "indeterminate";
}
__name24(isIndeterminate, "isIndeterminate");
function getCheckedState(checked) {
  return isIndeterminate(checked) ? "indeterminate" : checked ? "checked" : "unchecked";
}
__name24(getCheckedState, "getCheckedState");
function focusFirst3(candidates) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name24(focusFirst3, "focusFirst");
function wrapArray2(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name24(wrapArray2, "wrapArray");
function getNextMatch(values, search, currentMatch) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentMatchIndex = currentMatch ? values.indexOf(currentMatch) : -1, wrappedValues = wrapArray2(values, Math.max(currentMatchIndex, 0));
  normalizedSearch.length === 1 && (wrappedValues = wrappedValues.filter((v) => v !== currentMatch));
  let nextMatch = wrappedValues.find(
    (value) => value.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextMatch !== currentMatch ? nextMatch : void 0;
}
__name24(getNextMatch, "getNextMatch");
function isPointInPolygon(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name24(isPointInPolygon, "isPointInPolygon");
function isPointerInGraceArea(event, area) {
  if (!area) return !1;
  let cursorPos = { x: event.clientX, y: event.clientY };
  return isPointInPolygon(cursorPos, area);
}
__name24(isPointerInGraceArea, "isPointerInGraceArea");
function whenMouse(handler) {
  return (event) => event.pointerType === "mouse" ? handler(event) : void 0;
}
__name24(whenMouse, "whenMouse");
var Root32 = Menu, Anchor2 = MenuAnchor, Portal3 = MenuPortal, Content2 = MenuContent, Group = MenuGroup, Label = MenuLabel, Item2 = MenuItem, CheckboxItem = MenuCheckboxItem, RadioGroup = MenuRadioGroup, RadioItem = MenuRadioItem, ItemIndicator = MenuItemIndicator, Separator = MenuSeparator, Arrow22 = MenuArrow, Sub = MenuSub, SubTrigger = MenuSubTrigger, SubContent = MenuSubContent;

// vora/node_modules/@radix-ui/react-dropdown-menu/dist/index.mjs
var dist_exports5 = {};
__export(dist_exports5, {
  Arrow: () => Arrow23,
  CheckboxItem: () => CheckboxItem2,
  Content: () => Content22,
  DropdownMenu: () => DropdownMenu,
  DropdownMenuArrow: () => DropdownMenuArrow,
  DropdownMenuCheckboxItem: () => DropdownMenuCheckboxItem,
  DropdownMenuContent: () => DropdownMenuContent,
  DropdownMenuGroup: () => DropdownMenuGroup,
  DropdownMenuItem: () => DropdownMenuItem,
  DropdownMenuItemIndicator: () => DropdownMenuItemIndicator,
  DropdownMenuLabel: () => DropdownMenuLabel,
  DropdownMenuPortal: () => DropdownMenuPortal,
  DropdownMenuRadioGroup: () => DropdownMenuRadioGroup,
  DropdownMenuRadioItem: () => DropdownMenuRadioItem,
  DropdownMenuSeparator: () => DropdownMenuSeparator,
  DropdownMenuSub: () => DropdownMenuSub,
  DropdownMenuSubContent: () => DropdownMenuSubContent,
  DropdownMenuSubTrigger: () => DropdownMenuSubTrigger,
  DropdownMenuTrigger: () => DropdownMenuTrigger,
  Group: () => Group2,
  Item: () => Item22,
  ItemIndicator: () => ItemIndicator2,
  Label: () => Label2,
  Portal: () => Portal22,
  RadioGroup: () => RadioGroup2,
  RadioItem: () => RadioItem2,
  Root: () => Root23,
  Separator: () => Separator2,
  Sub: () => Sub2,
  SubContent: () => SubContent2,
  SubTrigger: () => SubTrigger2,
  Trigger: () => Trigger,
  createDropdownMenuScope: () => createDropdownMenuScope
});
var React36 = __toESM(require("react"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime"), __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 }), DROPDOWN_MENU_NAME = "DropdownMenu", [createDropdownMenuContext, createDropdownMenuScope] = createContextScope(
  DROPDOWN_MENU_NAME,
  [createMenuScope]
), useMenuScope = createMenuScope(), [DropdownMenuProvider, useDropdownMenuContext] = createDropdownMenuContext(DROPDOWN_MENU_NAME), DropdownMenu = /* @__PURE__ */ __name25((props) => {
  let {
    __scopeDropdownMenu,
    children,
    dir,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, menuScope = useMenuScope(__scopeDropdownMenu), triggerRef = React36.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DROPDOWN_MENU_NAME
  });
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    DropdownMenuProvider,
    {
      scope: __scopeDropdownMenu,
      triggerId: useId(),
      triggerRef,
      contentId: useId(),
      open,
      onOpenChange: setOpen,
      onOpenToggle: React36.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Root32, { ...menuScope, open, onOpenChange: setOpen, dir, modal, children })
    }
  );
}, "DropdownMenu"), TRIGGER_NAME2 = "DropdownMenuTrigger", DropdownMenuTrigger = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, disabled = !1, ...triggerProps } = props, context = useDropdownMenuContext(TRIGGER_NAME2, __scopeDropdownMenu), menuScope = useMenuScope(__scopeDropdownMenu), composedRefs = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Anchor2, { asChild: !0, ...menuScope, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.button,
      {
        type: "button",
        id: context.triggerId,
        "aria-haspopup": "menu",
        "aria-expanded": context.open,
        "aria-controls": context.open ? context.contentId : void 0,
        "data-state": context.open ? "open" : "closed",
        "data-disabled": disabled ? "" : void 0,
        disabled,
        ...triggerProps,
        ref: composedRefs,
        onPointerDown: composeEventHandlers(props.onPointerDown, (event) => {
          !disabled && event.button === 0 && event.ctrlKey === !1 && (context.onOpenToggle(), context.open || event.preventDefault());
        }),
        onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
          disabled || (["Enter", " "].includes(event.key) && context.onOpenToggle(), event.key === "ArrowDown" && context.onOpenChange(!0), ["Enter", " ", "ArrowDown"].includes(event.key) && event.preventDefault());
        })
      }
    ) });
  }, "DropdownMenuTrigger")
), DropdownMenuPortal = /* @__PURE__ */ __name25((props) => {
  let { __scopeDropdownMenu, ...portalProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Portal3, { ...menuScope, ...portalProps });
}, "DropdownMenuPortal"), CONTENT_NAME4 = "DropdownMenuContent", DropdownMenuContent = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...contentProps } = props, context = useDropdownMenuContext(CONTENT_NAME4, __scopeDropdownMenu), menuScope = useMenuScope(__scopeDropdownMenu), hasInteractedOutsideRef = React36.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Content2,
      {
        id: context.contentId,
        "aria-labelledby": context.triggerId,
        ...menuScope,
        ...contentProps,
        ref: forwardedRef,
        onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => {
          hasInteractedOutsideRef.current || context.triggerRef.current?.focus(), hasInteractedOutsideRef.current = !1, event.preventDefault();
        }),
        onInteractOutside: composeEventHandlers(props.onInteractOutside, (event) => {
          let originalEvent = event.detail.originalEvent, ctrlLeftClick = originalEvent.button === 0 && originalEvent.ctrlKey === !0, isRightClick = originalEvent.button === 2 || ctrlLeftClick;
          (!context.modal || isRightClick) && (hasInteractedOutsideRef.current = !0);
        }),
        style: {
          ...props.style,
          "--radix-dropdown-menu-content-transform-origin": "var(--radix-popper-transform-origin)",
          "--radix-dropdown-menu-content-available-width": "var(--radix-popper-available-width)",
          "--radix-dropdown-menu-content-available-height": "var(--radix-popper-available-height)",
          "--radix-dropdown-menu-trigger-width": "var(--radix-popper-anchor-width)",
          "--radix-dropdown-menu-trigger-height": "var(--radix-popper-anchor-height)"
        }
      }
    );
  }, "DropdownMenuContent")
), DropdownMenuGroup = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...groupProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Group, { ...menuScope, ...groupProps, ref: forwardedRef });
  }, "DropdownMenuGroup")
), DropdownMenuLabel = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...labelProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Label, { ...menuScope, ...labelProps, ref: forwardedRef });
  }, "DropdownMenuLabel")
), DropdownMenuItem = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...itemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Item2, { ...menuScope, ...itemProps, ref: forwardedRef });
  }, "DropdownMenuItem")
), DropdownMenuCheckboxItem = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...checkboxItemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(CheckboxItem, { ...menuScope, ...checkboxItemProps, ref: forwardedRef });
}, "DropdownMenuCheckboxItem")), DropdownMenuRadioGroup = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...radioGroupProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(RadioGroup, { ...menuScope, ...radioGroupProps, ref: forwardedRef });
}, "DropdownMenuRadioGroup")), DropdownMenuRadioItem = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...radioItemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(RadioItem, { ...menuScope, ...radioItemProps, ref: forwardedRef });
}, "DropdownMenuRadioItem")), DropdownMenuItemIndicator = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...itemIndicatorProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(ItemIndicator, { ...menuScope, ...itemIndicatorProps, ref: forwardedRef });
}, "DropdownMenuItemIndicator")), DropdownMenuSeparator = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...separatorProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Separator, { ...menuScope, ...separatorProps, ref: forwardedRef });
}, "DropdownMenuSeparator")), DropdownMenuArrow = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...arrowProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Arrow22, { ...menuScope, ...arrowProps, ref: forwardedRef });
  }, "DropdownMenuArrow")
), DropdownMenuSub = /* @__PURE__ */ __name25((props) => {
  let { __scopeDropdownMenu, children, open: openProp, onOpenChange, defaultOpen } = props, menuScope = useMenuScope(__scopeDropdownMenu), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: "DropdownMenuSub"
  });
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Sub, { ...menuScope, open, onOpenChange: setOpen, children });
}, "DropdownMenuSub"), DropdownMenuSubTrigger = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...subTriggerProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SubTrigger, { ...menuScope, ...subTriggerProps, ref: forwardedRef });
}, "DropdownMenuSubTrigger")), DropdownMenuSubContent = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...subContentProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    SubContent,
    {
      ...menuScope,
      ...subContentProps,
      ref: forwardedRef,
      style: {
        ...props.style,
        "--radix-dropdown-menu-content-transform-origin": "var(--radix-popper-transform-origin)",
        "--radix-dropdown-menu-content-available-width": "var(--radix-popper-available-width)",
        "--radix-dropdown-menu-content-available-height": "var(--radix-popper-available-height)",
        "--radix-dropdown-menu-trigger-width": "var(--radix-popper-anchor-width)",
        "--radix-dropdown-menu-trigger-height": "var(--radix-popper-anchor-height)"
      }
    }
  );
}, "DropdownMenuSubContent")), Root23 = DropdownMenu, Trigger = DropdownMenuTrigger, Portal22 = DropdownMenuPortal, Content22 = DropdownMenuContent, Group2 = DropdownMenuGroup, Label2 = DropdownMenuLabel, Item22 = DropdownMenuItem, CheckboxItem2 = DropdownMenuCheckboxItem, RadioGroup2 = DropdownMenuRadioGroup, RadioItem2 = DropdownMenuRadioItem, ItemIndicator2 = DropdownMenuItemIndicator, Separator2 = DropdownMenuSeparator, Arrow23 = DropdownMenuArrow, Sub2 = DropdownMenuSub, SubTrigger2 = DropdownMenuSubTrigger, SubContent2 = DropdownMenuSubContent;

// vora/node_modules/@radix-ui/react-use-previous/dist/index.mjs
var React37 = __toESM(require("react"), 1), __defProp27 = Object.defineProperty, __name26 = (target, value) => __defProp27(target, "name", { value, configurable: !0 });
function usePrevious(value) {
  let ref = React37.useRef({ value, previous: value });
  return React37.useMemo(() => (ref.current.value !== value && (ref.current.previous = ref.current.value, ref.current.value = value), ref.current.previous), [value]);
}
__name26(usePrevious, "usePrevious");

// vora/node_modules/@radix-ui/number/dist/index.mjs
var __defProp28 = Object.defineProperty, __name27 = (target, value) => __defProp28(target, "name", { value, configurable: !0 });
function clamp2(value, [min2, max2]) {
  return Math.min(max2, Math.max(min2, value));
}
__name27(clamp2, "clamp");

// vora/node_modules/@radix-ui/react-select/dist/index.mjs
var dist_exports7 = {};
__export(dist_exports7, {
  Arrow: () => SelectArrow,
  Content: () => SelectContent,
  Group: () => SelectGroup,
  Icon: () => SelectIcon,
  Item: () => SelectItem,
  ItemIndicator: () => SelectItemIndicator,
  ItemText: () => SelectItemText,
  Label: () => SelectLabel,
  Portal: () => SelectPortal,
  Root: () => Select,
  ScrollDownButton: () => SelectScrollDownButton,
  ScrollUpButton: () => SelectScrollUpButton,
  Select: () => Select,
  SelectArrow: () => SelectArrow,
  SelectContent: () => SelectContent,
  SelectGroup: () => SelectGroup,
  SelectIcon: () => SelectIcon,
  SelectItem: () => SelectItem,
  SelectItemIndicator: () => SelectItemIndicator,
  SelectItemText: () => SelectItemText,
  SelectLabel: () => SelectLabel,
  SelectPortal: () => SelectPortal,
  SelectScrollDownButton: () => SelectScrollDownButton,
  SelectScrollUpButton: () => SelectScrollUpButton,
  SelectSeparator: () => SelectSeparator,
  SelectTrigger: () => SelectTrigger,
  SelectValue: () => SelectValue,
  SelectViewport: () => SelectViewport,
  Separator: () => SelectSeparator,
  Trigger: () => SelectTrigger,
  Value: () => SelectValue,
  Viewport: () => SelectViewport,
  createSelectScope: () => createSelectScope,
  unstable_BubbleInput: () => SelectBubbleInput,
  unstable_Provider: () => SelectProvider,
  unstable_SelectBubbleInput: () => SelectBubbleInput,
  unstable_SelectProvider: () => SelectProvider
});
var React38 = __toESM(require("react"), 1), ReactDOM4 = __toESM(require("react-dom"), 1);
var import_jsx_runtime16 = require("react/jsx-runtime"), __defProp29 = Object.defineProperty, __name28 = (target, value) => __defProp29(target, "name", { value, configurable: !0 }), OPEN_KEYS = [" ", "Enter", "ArrowUp", "ArrowDown"], SELECTION_KEYS2 = [" ", "Enter"], SELECT_NAME = "Select", [Collection3, useCollection3, createCollectionScope3] = createCollection(SELECT_NAME), [createSelectContext, createSelectScope] = createContextScope(SELECT_NAME, [
  createCollectionScope3,
  createPopperScope
]), usePopperScope2 = createPopperScope(), [SelectProviderImpl, useSelectContext] = createSelectContext(SELECT_NAME), [SelectNativeOptionsProvider, useSelectNativeOptionsContext] = createSelectContext(SELECT_NAME);
function SelectProvider(props) {
  let {
    __scopeSelect,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    value: valueProp,
    defaultValue,
    onValueChange,
    dir,
    name,
    autoComplete,
    disabled,
    required,
    form,
    // @ts-expect-error internal render prop used by `Select` to compose its default parts
    internal_do_not_use_render
  } = props, popperScope = usePopperScope2(__scopeSelect), [trigger, setTrigger] = React38.useState(null), [valueNode, setValueNode] = React38.useState(null), [valueNodeHasChildren, setValueNodeHasChildren] = React38.useState(!1), direction = useDirection(dir), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: SELECT_NAME
  }), [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue,
    onChange: onValueChange,
    caller: SELECT_NAME
  }), triggerPointerDownPosRef = React38.useRef(null), initialValueRef = React38.useRef(value);
  React38.useEffect(() => {
    let associatedForm = form ? trigger?.ownerDocument.getElementById(form) : trigger?.form;
    if (associatedForm instanceof HTMLFormElement) {
      let reset = /* @__PURE__ */ __name28(() => setValue(initialValueRef.current), "reset");
      return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
    }
  }, [form, trigger, setValue]);
  let isFormControl = trigger ? !!form || !!trigger.closest("form") : !0, [nativeOptionsSet, setNativeOptionsSet] = React38.useState(/* @__PURE__ */ new Set()), contentId = useId(), nativeSelectKey = Array.from(nativeOptionsSet).map((option) => option.props.value).join(";"), handleNativeOptionAdd = React38.useCallback((option) => {
    setNativeOptionsSet((prev) => new Set(prev).add(option));
  }, []), handleNativeOptionRemove = React38.useCallback((option) => {
    setNativeOptionsSet((prev) => {
      let optionsSet = new Set(prev);
      return optionsSet.delete(option), optionsSet;
    });
  }, []), context = {
    required,
    trigger,
    onTriggerChange: setTrigger,
    valueNode,
    onValueNodeChange: setValueNode,
    valueNodeHasChildren,
    onValueNodeHasChildrenChange: setValueNodeHasChildren,
    contentId,
    value,
    onValueChange: setValue,
    open,
    onOpenChange: setOpen,
    dir: direction,
    triggerPointerDownPosRef,
    disabled,
    name,
    autoComplete,
    form,
    nativeOptions: nativeOptionsSet,
    nativeSelectKey,
    isFormControl
  };
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SelectProviderImpl, { scope: __scopeSelect, ...context, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Collection3.Provider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    SelectNativeOptionsProvider,
    {
      scope: __scopeSelect,
      onNativeOptionAdd: handleNativeOptionAdd,
      onNativeOptionRemove: handleNativeOptionRemove,
      children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(context) : children
    }
  ) }) }) });
}
__name28(SelectProvider, "SelectProvider");
var Select = /* @__PURE__ */ __name28((props) => {
  let { __scopeSelect, children, ...providerProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    SelectProvider,
    {
      __scopeSelect,
      ...providerProps,
      internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
        children,
        isFormControl ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          SelectBubbleInput,
          {
            __scopeSelect
          }
        ) : null
      ] })
    }
  );
}, "Select"), TRIGGER_NAME3 = "SelectTrigger", SelectTrigger = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, disabled = !1, ...triggerProps } = props, popperScope = usePopperScope2(__scopeSelect), context = useSelectContext(TRIGGER_NAME3, __scopeSelect), isDisabled = context.disabled || disabled, composedRefs = useComposedRefs(forwardedRef, context.onTriggerChange), getItems = useCollection3(__scopeSelect), pointerTypeRef = React38.useRef("touch"), [searchRef, handleTypeaheadSearch, resetTypeahead] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.value === context.value), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem !== void 0 && context.onValueChange(nextItem.value);
    }), handleOpen = /* @__PURE__ */ __name28((pointerEvent) => {
      isDisabled || (context.onOpenChange(!0), resetTypeahead()), pointerEvent && (context.triggerPointerDownPosRef.current = {
        x: Math.round(pointerEvent.pageX),
        y: Math.round(pointerEvent.pageY)
      });
    }, "handleOpen");
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.button,
      {
        type: "button",
        role: "combobox",
        "aria-controls": context.open ? context.contentId : void 0,
        "aria-expanded": context.open,
        "aria-required": context.required,
        "aria-autocomplete": "none",
        dir: context.dir,
        "data-state": context.open ? "open" : "closed",
        disabled: isDisabled,
        "data-disabled": isDisabled ? "" : void 0,
        "data-placeholder": shouldShowPlaceholder(context.value) ? "" : void 0,
        ...triggerProps,
        ref: composedRefs,
        onClick: composeEventHandlers(triggerProps.onClick, (event) => {
          event.currentTarget.focus(), pointerTypeRef.current !== "mouse" && handleOpen(event);
        }),
        onPointerDown: composeEventHandlers(triggerProps.onPointerDown, (event) => {
          pointerTypeRef.current = event.pointerType;
          let target = event.target;
          target.hasPointerCapture(event.pointerId) && target.releasePointerCapture(event.pointerId), event.button === 0 && event.ctrlKey === !1 && event.pointerType === "mouse" && (handleOpen(event), event.preventDefault());
        }),
        onKeyDown: composeEventHandlers(triggerProps.onKeyDown, (event) => {
          let isTypingAhead = searchRef.current !== "";
          !(event.ctrlKey || event.altKey || event.metaKey) && event.key.length === 1 && handleTypeaheadSearch(event.key), !(isTypingAhead && event.key === " ") && OPEN_KEYS.includes(event.key) && (handleOpen(), event.preventDefault());
        })
      }
    ) });
  }, "SelectTrigger")
), VALUE_NAME = "SelectValue", SelectValue = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, className, style, children, placeholder = "", ...valueProps } = props, context = useSelectContext(VALUE_NAME, __scopeSelect), { onValueNodeHasChildrenChange } = context, hasChildren = children !== void 0, composedRefs = useComposedRefs(forwardedRef, context.onValueNodeChange);
    useLayoutEffect2(() => {
      onValueNodeHasChildrenChange(hasChildren);
    }, [onValueNodeHasChildrenChange, hasChildren]);
    let showPlaceholder = shouldShowPlaceholder(context.value);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.span,
      {
        ...valueProps,
        asChild: showPlaceholder ? !1 : valueProps.asChild,
        ref: composedRefs,
        style: { pointerEvents: "none" },
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(React38.Fragment, { children: showPlaceholder ? placeholder : children }, showPlaceholder ? "placeholder" : "value")
      }
    );
  }, "SelectValue")
), SelectIcon = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, children, ...iconProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Primitive.span, { "aria-hidden": !0, ...iconProps, ref: forwardedRef, children: children || "\u25BC" });
  }, "SelectIcon")
), PORTAL_NAME3 = "SelectPortal", [PortalProvider3, usePortalContext3] = createSelectContext(PORTAL_NAME3, {
  forceMount: void 0
}), SelectPortal = /* @__PURE__ */ __name28((props) => {
  let { __scopeSelect, forceMount, ...portalProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(PortalProvider3, { scope: props.__scopeSelect, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Portal, { asChild: !0, ...portalProps }) });
}, "SelectPortal"), CONTENT_NAME5 = "SelectContent", SelectContent = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let portalContext = usePortalContext3(CONTENT_NAME5, props.__scopeSelect), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useSelectContext(CONTENT_NAME5, props.__scopeSelect), [fragment, setFragment] = React38.useState();
    return useLayoutEffect2(() => {
      setFragment(new DocumentFragment());
    }, []), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Presence, { present: forceMount || context.open, children: ({ present }) => present ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SelectContentImpl, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SelectContentFragment, { ...contentProps, fragment }) });
  }, "SelectContent")
), SelectContentFragment = /* @__PURE__ */ React38.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let { __scopeSelect, children, fragment } = props;
  return fragment ? ReactDOM4.createPortal(
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SelectContentProvider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Collection3.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("div", { ref: forwardedRef, children }) }) }),
    fragment
  ) : null;
}, "SelectContentFragment")), CONTENT_MARGIN = 10, [SelectContentProvider, useSelectContentContext] = createSelectContext(CONTENT_NAME5), Slot3 = createSlot("SelectContent.RemoveScroll"), SelectContentImpl = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect } = props, {
      position = "item-aligned",
      onCloseAutoFocus,
      onEscapeKeyDown,
      onPointerDownOutside,
      //
      // PopperContent props
      side,
      sideOffset,
      align,
      alignOffset,
      arrowPadding,
      collisionBoundary,
      collisionPadding,
      sticky,
      hideWhenDetached,
      avoidCollisions,
      //
      ...contentProps
    } = props, context = useSelectContext(CONTENT_NAME5, __scopeSelect), [content, setContent] = React38.useState(null), [viewport, setViewport] = React38.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [selectedItem, setSelectedItem] = React38.useState(null), [selectedItemText, setSelectedItemText] = React38.useState(
      null
    ), getItems = useCollection3(__scopeSelect), [isPositioned, setIsPositioned] = React38.useState(!1), firstValidItemFoundRef = React38.useRef(!1);
    React38.useEffect(() => {
      if (content) return hideOthers(content);
    }, [content]), useFocusGuards();
    let focusFirst4 = React38.useCallback(
      (candidates) => {
        let [firstItem, ...restItems] = getItems().map((item) => item.ref.current), [lastItem] = restItems.slice(-1), PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
        for (let candidate of candidates)
          if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate?.scrollIntoView({ block: "nearest" }), candidate === firstItem && viewport && (viewport.scrollTop = 0), candidate === lastItem && viewport && (viewport.scrollTop = viewport.scrollHeight), candidate?.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
      },
      [getItems, viewport]
    ), focusSelectedItem = React38.useCallback(
      () => focusFirst4([selectedItem, content]),
      [focusFirst4, selectedItem, content]
    );
    React38.useEffect(() => {
      isPositioned && focusSelectedItem();
    }, [isPositioned, focusSelectedItem]);
    let { onOpenChange, triggerPointerDownPosRef } = context;
    React38.useEffect(() => {
      if (content) {
        let pointerMoveDelta = { x: 0, y: 0 }, handlePointerMove = /* @__PURE__ */ __name28((event) => {
          pointerMoveDelta = {
            x: Math.abs(Math.round(event.pageX) - (triggerPointerDownPosRef.current?.x ?? 0)),
            y: Math.abs(Math.round(event.pageY) - (triggerPointerDownPosRef.current?.y ?? 0))
          };
        }, "handlePointerMove"), handlePointerUp = /* @__PURE__ */ __name28((event) => {
          pointerMoveDelta.x <= 10 && pointerMoveDelta.y <= 10 ? event.preventDefault() : event.composedPath().includes(content) || onOpenChange(!1), document.removeEventListener("pointermove", handlePointerMove), triggerPointerDownPosRef.current = null;
        }, "handlePointerUp");
        return triggerPointerDownPosRef.current !== null && (document.addEventListener("pointermove", handlePointerMove), document.addEventListener("pointerup", handlePointerUp, { capture: !0, once: !0 })), () => {
          document.removeEventListener("pointermove", handlePointerMove), document.removeEventListener("pointerup", handlePointerUp, { capture: !0 });
        };
      }
    }, [content, onOpenChange, triggerPointerDownPosRef]), React38.useEffect(() => {
      let close = /* @__PURE__ */ __name28(() => onOpenChange(!1), "close");
      return window.addEventListener("blur", close), window.addEventListener("resize", close), () => {
        window.removeEventListener("blur", close), window.removeEventListener("resize", close);
      };
    }, [onOpenChange]);
    let [searchRef, handleTypeaheadSearch] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.ref.current === document.activeElement), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem && setTimeout(() => nextItem.ref.current?.focus());
    }), itemRefCallback = React38.useCallback(
      (node, value, disabled) => {
        let isFirstValidItem = !firstValidItemFoundRef.current && !disabled;
        (context.value !== void 0 && context.value === value || isFirstValidItem) && (setSelectedItem(node), isFirstValidItem && (firstValidItemFoundRef.current = !0));
      },
      [context.value]
    ), handleItemLeave = React38.useCallback(() => content?.focus(), [content]), itemTextRefCallback = React38.useCallback(
      (node, value, disabled) => {
        let isFirstValidItem = !firstValidItemFoundRef.current && !disabled;
        (context.value !== void 0 && context.value === value || isFirstValidItem) && setSelectedItemText(node);
      },
      [context.value]
    ), SelectPosition = position === "popper" ? SelectPopperPosition : SelectItemAlignedPosition, popperContentProps = SelectPosition === SelectPopperPosition ? {
      side,
      sideOffset,
      align,
      alignOffset,
      arrowPadding,
      collisionBoundary,
      collisionPadding,
      sticky,
      hideWhenDetached,
      avoidCollisions
    } : {};
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      SelectContentProvider,
      {
        scope: __scopeSelect,
        content,
        viewport,
        onViewportChange: setViewport,
        itemRefCallback,
        selectedItem,
        onItemLeave: handleItemLeave,
        itemTextRefCallback,
        focusSelectedItem,
        selectedItemText,
        position,
        isPositioned,
        searchRef,
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Combination_default, { as: Slot3, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          FocusScope,
          {
            asChild: !0,
            trapped: context.open,
            onMountAutoFocus: (event) => {
              event.preventDefault();
            },
            onUnmountAutoFocus: composeEventHandlers(onCloseAutoFocus, (event) => {
              context.trigger?.focus({ preventScroll: !0 }), event.preventDefault();
            }),
            children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents: !0,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside: (event) => event.preventDefault(),
                onDismiss: () => context.onOpenChange(!1),
                children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
                  SelectPosition,
                  {
                    role: "listbox",
                    id: context.contentId,
                    "data-state": context.open ? "open" : "closed",
                    dir: context.dir,
                    onContextMenu: (event) => event.preventDefault(),
                    ...contentProps,
                    ...popperContentProps,
                    onPlaced: () => setIsPositioned(!0),
                    ref: composedRefs,
                    style: {
                      // flex layout so we can place the scroll buttons properly
                      display: "flex",
                      flexDirection: "column",
                      // reset the outline by default as the content MAY get focused
                      outline: "none",
                      ...contentProps.style
                    },
                    onKeyDown: composeEventHandlers(contentProps.onKeyDown, (event) => {
                      let isModifierKey = event.ctrlKey || event.altKey || event.metaKey;
                      if (event.key === "Tab" && event.preventDefault(), !isModifierKey && event.key.length === 1 && handleTypeaheadSearch(event.key), ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
                        let candidateNodes = getItems().filter((item) => !item.disabled).map((item) => item.ref.current);
                        if (["ArrowUp", "End"].includes(event.key) && (candidateNodes = candidateNodes.slice().reverse()), ["ArrowUp", "ArrowDown"].includes(event.key)) {
                          let currentElement = event.target, currentIndex = candidateNodes.indexOf(currentElement);
                          candidateNodes = candidateNodes.slice(currentIndex + 1);
                        }
                        setTimeout(() => focusFirst4(candidateNodes)), event.preventDefault();
                      }
                    })
                  }
                )
              }
            )
          }
        ) })
      }
    );
  }, "SelectContentImpl")
), SelectItemAlignedPosition = /* @__PURE__ */ React38.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let { __scopeSelect, onPlaced, ...popperProps } = props, context = useSelectContext(CONTENT_NAME5, __scopeSelect), contentContext = useSelectContentContext(CONTENT_NAME5, __scopeSelect), [contentWrapper, setContentWrapper] = React38.useState(null), [content, setContent] = React38.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), getItems = useCollection3(__scopeSelect), shouldExpandOnScrollRef = React38.useRef(!1), shouldRepositionRef = React38.useRef(!0), { viewport, selectedItem, selectedItemText, focusSelectedItem } = contentContext, position = React38.useCallback(() => {
    if (context.trigger && context.valueNode && contentWrapper && content && viewport && selectedItem && selectedItemText) {
      let triggerRect = context.trigger.getBoundingClientRect(), contentRect = content.getBoundingClientRect(), valueNodeRect = context.valueNode.getBoundingClientRect(), itemTextRect = selectedItemText.getBoundingClientRect();
      if (context.dir !== "rtl") {
        let itemTextOffset = itemTextRect.left - contentRect.left, left = valueNodeRect.left - itemTextOffset, leftDelta = triggerRect.left - left, minContentWidth = triggerRect.width + leftDelta, contentWidth = Math.max(minContentWidth, contentRect.width), rightEdge = window.innerWidth - CONTENT_MARGIN, clampedLeft = clamp2(left, [
          CONTENT_MARGIN,
          // Prevents the content from going off the starting edge of the
          // viewport. It may still go off the ending edge, but this can be
          // controlled by the user since they may want to manage overflow in a
          // specific way.
          // https://github.com/radix-ui/primitives/issues/2049
          Math.max(CONTENT_MARGIN, rightEdge - contentWidth)
        ]);
        contentWrapper.style.minWidth = minContentWidth + "px", contentWrapper.style.left = clampedLeft + "px";
      } else {
        let itemTextOffset = contentRect.right - itemTextRect.right, right = window.innerWidth - valueNodeRect.right - itemTextOffset, rightDelta = window.innerWidth - triggerRect.right - right, minContentWidth = triggerRect.width + rightDelta, contentWidth = Math.max(minContentWidth, contentRect.width), leftEdge = window.innerWidth - CONTENT_MARGIN, clampedRight = clamp2(right, [
          CONTENT_MARGIN,
          Math.max(CONTENT_MARGIN, leftEdge - contentWidth)
        ]);
        contentWrapper.style.minWidth = minContentWidth + "px", contentWrapper.style.right = clampedRight + "px";
      }
      let items = getItems(), availableHeight = window.innerHeight - CONTENT_MARGIN * 2, itemsHeight = viewport.scrollHeight, contentStyles = window.getComputedStyle(content), contentBorderTopWidth = parseInt(contentStyles.borderTopWidth, 10), contentPaddingTop = parseInt(contentStyles.paddingTop, 10), contentBorderBottomWidth = parseInt(contentStyles.borderBottomWidth, 10), contentPaddingBottom = parseInt(contentStyles.paddingBottom, 10), fullContentHeight = contentBorderTopWidth + contentPaddingTop + itemsHeight + contentPaddingBottom + contentBorderBottomWidth, minContentHeight = Math.min(selectedItem.offsetHeight * 5, fullContentHeight), viewportStyles = window.getComputedStyle(viewport), viewportPaddingTop = parseInt(viewportStyles.paddingTop, 10), viewportPaddingBottom = parseInt(viewportStyles.paddingBottom, 10), topEdgeToTriggerMiddle = triggerRect.top + triggerRect.height / 2 - CONTENT_MARGIN, triggerMiddleToBottomEdge = availableHeight - topEdgeToTriggerMiddle, selectedItemHalfHeight = selectedItem.offsetHeight / 2, itemOffsetMiddle = selectedItem.offsetTop + selectedItemHalfHeight, contentTopToItemMiddle = contentBorderTopWidth + contentPaddingTop + itemOffsetMiddle, itemMiddleToContentBottom = fullContentHeight - contentTopToItemMiddle;
      if (contentTopToItemMiddle <= topEdgeToTriggerMiddle) {
        let isLastItem = items.length > 0 && selectedItem === items[items.length - 1].ref.current;
        contentWrapper.style.bottom = "0px";
        let viewportOffsetBottom = content.clientHeight - viewport.offsetTop - viewport.offsetHeight, clampedTriggerMiddleToBottomEdge = Math.max(
          triggerMiddleToBottomEdge,
          selectedItemHalfHeight + // viewport might have padding bottom, include it to avoid a scrollable viewport
          (isLastItem ? viewportPaddingBottom : 0) + viewportOffsetBottom + contentBorderBottomWidth
        ), height = contentTopToItemMiddle + clampedTriggerMiddleToBottomEdge;
        contentWrapper.style.height = height + "px";
      } else {
        let isFirstItem = items.length > 0 && selectedItem === items[0].ref.current;
        contentWrapper.style.top = "0px";
        let height = Math.max(
          topEdgeToTriggerMiddle,
          contentBorderTopWidth + viewport.offsetTop + // viewport might have padding top, include it to avoid a scrollable viewport
          (isFirstItem ? viewportPaddingTop : 0) + selectedItemHalfHeight
        ) + itemMiddleToContentBottom;
        contentWrapper.style.height = height + "px", viewport.scrollTop = contentTopToItemMiddle - topEdgeToTriggerMiddle + viewport.offsetTop;
      }
      contentWrapper.style.margin = "".concat(CONTENT_MARGIN, "px 0"), contentWrapper.style.minHeight = minContentHeight + "px", contentWrapper.style.maxHeight = availableHeight + "px", onPlaced?.(), requestAnimationFrame(() => shouldExpandOnScrollRef.current = !0);
    }
  }, [
    getItems,
    context.trigger,
    context.valueNode,
    contentWrapper,
    content,
    viewport,
    selectedItem,
    selectedItemText,
    context.dir,
    onPlaced
  ]);
  useLayoutEffect2(() => position(), [position]);
  let [contentZIndex, setContentZIndex] = React38.useState();
  useLayoutEffect2(() => {
    content && setContentZIndex(window.getComputedStyle(content).zIndex);
  }, [content]);
  let handleScrollButtonChange = React38.useCallback(
    (node) => {
      node && shouldRepositionRef.current === !0 && (position(), focusSelectedItem?.(), shouldRepositionRef.current = !1);
    },
    [position, focusSelectedItem]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    SelectViewportProvider,
    {
      scope: __scopeSelect,
      contentWrapper,
      shouldExpandOnScrollRef,
      onScrollButtonChange: handleScrollButtonChange,
      children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
        "div",
        {
          ref: setContentWrapper,
          style: {
            display: "flex",
            flexDirection: "column",
            position: "fixed",
            zIndex: contentZIndex
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            Primitive.div,
            {
              ...popperProps,
              ref: composedRefs,
              style: {
                // When we get the height of the content, it includes borders. If we were to set
                // the height without having `boxSizing: 'border-box'` it would be too big.
                boxSizing: "border-box",
                // We need to ensure the content doesn't get taller than the wrapper
                maxHeight: "100%",
                ...popperProps.style
              }
            }
          )
        }
      )
    }
  );
}, "SelectItemAlignedPosition")), SelectPopperPosition = /* @__PURE__ */ React38.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let {
    __scopeSelect,
    align = "start",
    collisionPadding = CONTENT_MARGIN,
    ...popperProps
  } = props, popperScope = usePopperScope2(__scopeSelect);
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    Content,
    {
      ...popperScope,
      ...popperProps,
      ref: forwardedRef,
      align,
      collisionPadding,
      style: {
        // Ensure border-box for floating-ui calculations
        boxSizing: "border-box",
        ...popperProps.style,
        "--radix-select-content-transform-origin": "var(--radix-popper-transform-origin)",
        "--radix-select-content-available-width": "var(--radix-popper-available-width)",
        "--radix-select-content-available-height": "var(--radix-popper-available-height)",
        "--radix-select-trigger-width": "var(--radix-popper-anchor-width)",
        "--radix-select-trigger-height": "var(--radix-popper-anchor-height)"
      }
    }
  );
}, "SelectPopperPosition")), [SelectViewportProvider, useSelectViewportContext] = createSelectContext(CONTENT_NAME5, {}), VIEWPORT_NAME = "SelectViewport", SelectViewport = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, nonce, ...viewportProps } = props, contentContext = useSelectContentContext(VIEWPORT_NAME, __scopeSelect), viewportContext = useSelectViewportContext(VIEWPORT_NAME, __scopeSelect), composedRefs = useComposedRefs(forwardedRef, contentContext.onViewportChange), prevScrollTopRef = React38.useRef(0);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
        "style",
        {
          dangerouslySetInnerHTML: {
            __html: "[data-radix-select-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-select-viewport]::-webkit-scrollbar{display:none}"
          },
          nonce
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Collection3.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
        Primitive.div,
        {
          "data-radix-select-viewport": "",
          role: "presentation",
          ...viewportProps,
          ref: composedRefs,
          style: {
            // we use position: 'relative' here on the `viewport` so that when we call
            // `selectedItem.offsetTop` in calculations, the offset is relative to the viewport
            // (independent of the scrollUpButton).
            position: "relative",
            flex: 1,
            // Viewport should only be scrollable in the vertical direction.
            // This won't work in vertical writing modes, so we'll need to
            // revisit this if/when that is supported
            // https://developer.chrome.com/blog/vertical-form-controls
            overflow: "hidden auto",
            ...viewportProps.style
          },
          onScroll: composeEventHandlers(viewportProps.onScroll, (event) => {
            let viewport = event.currentTarget, { contentWrapper, shouldExpandOnScrollRef } = viewportContext;
            if (shouldExpandOnScrollRef?.current && contentWrapper) {
              let scrolledBy = Math.abs(prevScrollTopRef.current - viewport.scrollTop);
              if (scrolledBy > 0) {
                let availableHeight = window.innerHeight - CONTENT_MARGIN * 2, cssMinHeight = parseFloat(contentWrapper.style.minHeight), cssHeight = parseFloat(contentWrapper.style.height), prevHeight = Math.max(cssMinHeight, cssHeight);
                if (prevHeight < availableHeight) {
                  let nextHeight = prevHeight + scrolledBy, clampedNextHeight = Math.min(availableHeight, nextHeight), heightDiff = nextHeight - clampedNextHeight;
                  contentWrapper.style.height = clampedNextHeight + "px", contentWrapper.style.bottom === "0px" && (viewport.scrollTop = heightDiff > 0 ? heightDiff : 0, contentWrapper.style.justifyContent = "flex-end");
                }
              }
            }
            prevScrollTopRef.current = viewport.scrollTop;
          })
        }
      ) })
    ] });
  }, "SelectViewport")
), GROUP_NAME2 = "SelectGroup", [SelectGroupContextProvider, useSelectGroupContext] = createSelectContext(GROUP_NAME2), SelectGroup = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, ...groupProps } = props, groupId = useId();
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SelectGroupContextProvider, { scope: __scopeSelect, id: groupId, children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Primitive.div, { role: "group", "aria-labelledby": groupId, ...groupProps, ref: forwardedRef }) });
  }, "SelectGroup")
), LABEL_NAME = "SelectLabel", SelectLabel = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, ...labelProps } = props, groupContext = useSelectGroupContext(LABEL_NAME, __scopeSelect);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Primitive.div, { id: groupContext.id, ...labelProps, ref: forwardedRef });
  }, "SelectLabel")
), ITEM_NAME3 = "SelectItem", [SelectItemContextProvider, useSelectItemContext] = createSelectContext(ITEM_NAME3), SelectItem = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let {
      __scopeSelect,
      value,
      disabled = !1,
      textValue: textValueProp,
      ...itemProps
    } = props, context = useSelectContext(ITEM_NAME3, __scopeSelect), contentContext = useSelectContentContext(ITEM_NAME3, __scopeSelect), isSelected = context.value === value, [textValue, setTextValue] = React38.useState(textValueProp ?? ""), [isFocused, setIsFocused] = React38.useState(!1), handleItemRefCallback = useCallbackRef(
      (node) => contentContext.itemRefCallback?.(node, value, disabled)
    ), composedRefs = useComposedRefs(forwardedRef, handleItemRefCallback), textId = useId(), pointerTypeRef = React38.useRef("touch"), handleSelect = /* @__PURE__ */ __name28(() => {
      disabled || (context.onValueChange(value), context.onOpenChange(!1));
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      SelectItemContextProvider,
      {
        scope: __scopeSelect,
        value,
        disabled,
        textId,
        isSelected,
        onItemTextChange: React38.useCallback((node) => {
          setTextValue((prevTextValue) => prevTextValue || (node?.textContent ?? "").trim());
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          Collection3.ItemSlot,
          {
            scope: __scopeSelect,
            value,
            disabled,
            textValue,
            children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
              Primitive.div,
              {
                role: "option",
                "aria-labelledby": textId,
                "data-highlighted": isFocused ? "" : void 0,
                "aria-selected": isSelected && isFocused,
                "data-state": isSelected ? "checked" : "unchecked",
                "aria-disabled": disabled || void 0,
                "data-disabled": disabled ? "" : void 0,
                tabIndex: disabled ? void 0 : -1,
                ...itemProps,
                ref: composedRefs,
                onFocus: composeEventHandlers(itemProps.onFocus, () => setIsFocused(!0)),
                onBlur: composeEventHandlers(itemProps.onBlur, () => setIsFocused(!1)),
                onClick: composeEventHandlers(itemProps.onClick, () => {
                  pointerTypeRef.current !== "mouse" && handleSelect();
                }),
                onPointerUp: composeEventHandlers(itemProps.onPointerUp, () => {
                  pointerTypeRef.current === "mouse" && handleSelect();
                }),
                onPointerDown: composeEventHandlers(itemProps.onPointerDown, (event) => {
                  pointerTypeRef.current = event.pointerType;
                }),
                onPointerMove: composeEventHandlers(itemProps.onPointerMove, (event) => {
                  pointerTypeRef.current = event.pointerType, disabled ? contentContext.onItemLeave?.() : pointerTypeRef.current === "mouse" && event.currentTarget.focus({ preventScroll: !0 });
                }),
                onPointerLeave: composeEventHandlers(itemProps.onPointerLeave, (event) => {
                  event.currentTarget === document.activeElement && contentContext.onItemLeave?.();
                }),
                onKeyDown: composeEventHandlers(itemProps.onKeyDown, (event) => {
                  disabled || event.target !== event.currentTarget || contentContext.searchRef?.current !== "" && event.key === " " || (SELECTION_KEYS2.includes(event.key) && handleSelect(), event.key === " " && event.preventDefault());
                })
              }
            )
          }
        )
      }
    );
  }, "SelectItem")
), ITEM_TEXT_NAME = "SelectItemText", SelectItemText = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, className, style, ...itemTextProps } = props, context = useSelectContext(ITEM_TEXT_NAME, __scopeSelect), contentContext = useSelectContentContext(ITEM_TEXT_NAME, __scopeSelect), itemContext = useSelectItemContext(ITEM_TEXT_NAME, __scopeSelect), nativeOptionsContext = useSelectNativeOptionsContext(ITEM_TEXT_NAME, __scopeSelect), [itemTextNode, setItemTextNode] = React38.useState(null), handleItemTextRefCallback = useCallbackRef(
      (node) => contentContext.itemTextRefCallback?.(node, itemContext.value, itemContext.disabled)
    ), composedRefs = useComposedRefs(
      forwardedRef,
      setItemTextNode,
      itemContext.onItemTextChange,
      handleItemTextRefCallback
    ), textContent = itemTextNode?.textContent, nativeOption = React38.useMemo(
      () => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("option", { value: itemContext.value, disabled: itemContext.disabled, children: textContent }, itemContext.value),
      [itemContext.disabled, itemContext.value, textContent]
    ), { onNativeOptionAdd, onNativeOptionRemove } = nativeOptionsContext;
    return useLayoutEffect2(() => (onNativeOptionAdd(nativeOption), () => onNativeOptionRemove(nativeOption)), [onNativeOptionAdd, onNativeOptionRemove, nativeOption]), /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Primitive.span, { id: itemContext.textId, ...itemTextProps, ref: composedRefs }),
      itemContext.isSelected && context.valueNode && !context.valueNodeHasChildren && !shouldShowPlaceholder(context.value) ? ReactDOM4.createPortal(itemTextProps.children, context.valueNode) : null
    ] });
  }, "SelectItemText")
), ITEM_INDICATOR_NAME2 = "SelectItemIndicator", SelectItemIndicator = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, ...itemIndicatorProps } = props;
    return useSelectItemContext(ITEM_INDICATOR_NAME2, __scopeSelect).isSelected ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Primitive.span, { "aria-hidden": !0, ...itemIndicatorProps, ref: forwardedRef }) : null;
  }, "SelectItemIndicator")
), SCROLL_UP_BUTTON_NAME = "SelectScrollUpButton", SelectScrollUpButton = /* @__PURE__ */ React38.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), [canScrollUp, setCanScrollUp] = React38.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let canScrollUp2 = viewport.scrollTop > 0;
        setCanScrollUp(canScrollUp2);
      };
      var handleScroll2 = handleScroll22;
      __name28(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollUp ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    SelectScrollButtonImpl,
    {
      ...props,
      ref: composedRefs,
      onAutoScroll: () => {
        let { viewport, selectedItem } = contentContext;
        viewport && selectedItem && (viewport.scrollTop = viewport.scrollTop - selectedItem.offsetHeight);
      }
    }
  ) : null;
}, "SelectScrollUpButton")), SCROLL_DOWN_BUTTON_NAME = "SelectScrollDownButton", SelectScrollDownButton = /* @__PURE__ */ React38.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), [canScrollDown, setCanScrollDown] = React38.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let maxScroll = viewport.scrollHeight - viewport.clientHeight, canScrollDown2 = Math.ceil(viewport.scrollTop) < maxScroll;
        setCanScrollDown(canScrollDown2);
      };
      var handleScroll2 = handleScroll22;
      __name28(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollDown ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    SelectScrollButtonImpl,
    {
      ...props,
      ref: composedRefs,
      onAutoScroll: () => {
        let { viewport, selectedItem } = contentContext;
        viewport && selectedItem && (viewport.scrollTop = viewport.scrollTop + selectedItem.offsetHeight);
      }
    }
  ) : null;
}, "SelectScrollDownButton")), SelectScrollButtonImpl = /* @__PURE__ */ React38.forwardRef(/* @__PURE__ */ __name28(function(props, forwardedRef) {
  let { __scopeSelect, onAutoScroll, ...scrollIndicatorProps } = props, contentContext = useSelectContentContext("SelectScrollButton", __scopeSelect), autoScrollTimerRef = React38.useRef(null), getItems = useCollection3(__scopeSelect), clearAutoScrollTimer = React38.useCallback(() => {
    autoScrollTimerRef.current !== null && (window.clearInterval(autoScrollTimerRef.current), autoScrollTimerRef.current = null);
  }, []);
  return React38.useEffect(() => () => clearAutoScrollTimer(), [clearAutoScrollTimer]), useLayoutEffect2(() => {
    getItems().find((item) => item.ref.current === document.activeElement)?.ref.current?.scrollIntoView({ block: "nearest" });
  }, [getItems]), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
    Primitive.div,
    {
      "aria-hidden": !0,
      ...scrollIndicatorProps,
      ref: forwardedRef,
      style: { flexShrink: 0, ...scrollIndicatorProps.style },
      onPointerDown: composeEventHandlers(scrollIndicatorProps.onPointerDown, () => {
        autoScrollTimerRef.current === null && (autoScrollTimerRef.current = window.setInterval(onAutoScroll, 50));
      }),
      onPointerMove: composeEventHandlers(scrollIndicatorProps.onPointerMove, () => {
        contentContext.onItemLeave?.(), autoScrollTimerRef.current === null && (autoScrollTimerRef.current = window.setInterval(onAutoScroll, 50));
      }),
      onPointerLeave: composeEventHandlers(scrollIndicatorProps.onPointerLeave, () => {
        clearAutoScrollTimer();
      })
    }
  );
}, "SelectScrollButtonImpl")), SelectSeparator = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Primitive.div, { "aria-hidden": !0, ...separatorProps, ref: forwardedRef });
  }, "SelectSeparator")
), ARROW_NAME2 = "SelectArrow", SelectArrow = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeSelect, ...arrowProps } = props, popperScope = usePopperScope2(__scopeSelect);
    return useSelectContentContext(ARROW_NAME2, __scopeSelect).position === "popper" ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef }) : null;
  }, "SelectArrow")
), BUBBLE_INPUT_NAME = "SelectBubbleInput", SelectBubbleInput = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function({ __scopeSelect, ...props }, forwardedRef) {
    let context = useSelectContext(BUBBLE_INPUT_NAME, __scopeSelect), { value, onValueChange, required, disabled, name, autoComplete, form } = context, { nativeOptions, nativeSelectKey } = context, ref = React38.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), selectValue = value ?? "", prevValue = usePrevious(selectValue), hasEmptyValueOption = Array.from(nativeOptions).some(
      (option) => (option.props.value ?? "") === ""
    );
    return React38.useEffect(() => {
      let select = ref.current;
      if (!select) return;
      let selectProto = window.HTMLSelectElement.prototype, setValue = Object.getOwnPropertyDescriptor(
        selectProto,
        "value"
      ).set;
      if (prevValue !== selectValue && setValue) {
        let event = new Event("change", { bubbles: !0 });
        setValue.call(select, selectValue), select.dispatchEvent(event);
      }
    }, [prevValue, selectValue]), /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(
      Primitive.select,
      {
        "aria-hidden": !0,
        required,
        tabIndex: -1,
        name,
        autoComplete,
        disabled,
        form,
        onChange: (event) => onValueChange(event.target.value),
        ...props,
        style: { ...VISUALLY_HIDDEN_STYLES, ...props.style },
        ref: composedRefs,
        defaultValue: selectValue,
        children: [
          shouldShowPlaceholder(value) && !hasEmptyValueOption ? /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("option", { value: "" }) : null,
          Array.from(nativeOptions)
        ]
      },
      nativeSelectKey
    );
  }, "SelectBubbleInput")
);
function isFunction2(value) {
  return typeof value == "function";
}
__name28(isFunction2, "isFunction");
function shouldShowPlaceholder(value) {
  return value === "" || value === void 0;
}
__name28(shouldShowPlaceholder, "shouldShowPlaceholder");
function useTypeaheadSearch(onSearchChange) {
  let handleSearchChange = useCallbackRef(onSearchChange), searchRef = React38.useRef(""), timerRef = React38.useRef(0), handleTypeaheadSearch = React38.useCallback(
    (key) => {
      let search = searchRef.current + key;
      handleSearchChange(search), (/* @__PURE__ */ __name28((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search);
    },
    [handleSearchChange]
  ), resetTypeahead = React38.useCallback(() => {
    searchRef.current = "", window.clearTimeout(timerRef.current);
  }, []);
  return React38.useEffect(() => () => window.clearTimeout(timerRef.current), []), [searchRef, handleTypeaheadSearch, resetTypeahead];
}
__name28(useTypeaheadSearch, "useTypeaheadSearch");
function findNextItem(items, search, currentItem) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentItemIndex = currentItem ? items.indexOf(currentItem) : -1, wrappedItems = wrapArray3(items, Math.max(currentItemIndex, 0));
  normalizedSearch.length === 1 && (wrappedItems = wrappedItems.filter((v) => v !== currentItem));
  let nextItem = wrappedItems.find(
    (item) => item.textValue.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextItem !== currentItem ? nextItem : void 0;
}
__name28(findNextItem, "findNextItem");
function wrapArray3(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name28(wrapArray3, "wrapArray");

// vora/node_modules/@radix-ui/react-tooltip/dist/index.mjs
var dist_exports8 = {};
__export(dist_exports8, {
  Arrow: () => Arrow24,
  Content: () => Content23,
  Portal: () => Portal4,
  Provider: () => Provider,
  Root: () => Root33,
  Tooltip: () => Tooltip,
  TooltipArrow: () => TooltipArrow,
  TooltipContent: () => TooltipContent,
  TooltipPortal: () => TooltipPortal,
  TooltipProvider: () => TooltipProvider,
  TooltipTrigger: () => TooltipTrigger,
  Trigger: () => Trigger2,
  createTooltipScope: () => createTooltipScope
});
var React39 = __toESM(require("react"), 1);
var import_jsx_runtime17 = require("react/jsx-runtime"), __defProp30 = Object.defineProperty, __name29 = (target, value) => __defProp30(target, "name", { value, configurable: !0 }), [createTooltipContext, createTooltipScope] = createContextScope("Tooltip", [
  createPopperScope
]), usePopperScope3 = createPopperScope(), PROVIDER_NAME = "TooltipProvider", DEFAULT_DELAY_DURATION = 700, TOOLTIP_OPEN = "tooltip.open", [TooltipProviderContextProvider, useTooltipProviderContext] = createTooltipContext(PROVIDER_NAME), TooltipProvider = /* @__PURE__ */ __name29((props) => {
  let {
    __scopeTooltip,
    delayDuration = DEFAULT_DELAY_DURATION,
    skipDelayDuration = 300,
    disableHoverableContent = !1,
    children
  } = props, isOpenDelayedRef = React39.useRef(!0), isPointerInTransitRef = React39.useRef(!1), skipDelayTimerRef = React39.useRef(0);
  return React39.useEffect(() => {
    let skipDelayTimer = skipDelayTimerRef.current;
    return () => window.clearTimeout(skipDelayTimer);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
    TooltipProviderContextProvider,
    {
      scope: __scopeTooltip,
      isOpenDelayedRef,
      delayDuration,
      onOpen: React39.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), isOpenDelayedRef.current = !1);
      }, [skipDelayDuration]),
      onClose: React39.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), skipDelayTimerRef.current = window.setTimeout(
          () => isOpenDelayedRef.current = !0,
          skipDelayDuration
        ));
      }, [skipDelayDuration]),
      isPointerInTransitRef,
      onPointerInTransitChange: React39.useCallback((inTransit) => {
        isPointerInTransitRef.current = inTransit;
      }, []),
      disableHoverableContent,
      children
    }
  );
}, "TooltipProvider"), TOOLTIP_NAME = "Tooltip", [TooltipContextProvider, useTooltipContext] = createTooltipContext(TOOLTIP_NAME), Tooltip = /* @__PURE__ */ __name29((props) => {
  let {
    __scopeTooltip,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    disableHoverableContent: disableHoverableContentProp,
    delayDuration: delayDurationProp
  } = props, providerContext = useTooltipProviderContext(TOOLTIP_NAME, props.__scopeTooltip), popperScope = usePopperScope3(__scopeTooltip), [trigger, setTrigger] = React39.useState(null), [contentIdState, setContentId] = React39.useState(void 0), generatedContentId = useId(), openTimerRef = React39.useRef(0), disableHoverableContent = disableHoverableContentProp ?? providerContext.disableHoverableContent, delayDuration = delayDurationProp ?? providerContext.delayDuration, wasOpenDelayedRef = React39.useRef(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: /* @__PURE__ */ __name29((open2) => {
      open2 ? (providerContext.onOpen(), document.dispatchEvent(new CustomEvent(TOOLTIP_OPEN))) : providerContext.onClose(), onOpenChange?.(open2);
    }, "onChange"),
    caller: TOOLTIP_NAME
  }), stateAttribute = React39.useMemo(() => open ? wasOpenDelayedRef.current ? "delayed-open" : "instant-open" : "closed", [open]), handleOpen = React39.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, wasOpenDelayedRef.current = !1, setOpen(!0);
  }, [setOpen]), handleClose = React39.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, setOpen(!1);
  }, [setOpen]), handleDelayedOpen = React39.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = window.setTimeout(() => {
      wasOpenDelayedRef.current = !0, setOpen(!0), openTimerRef.current = 0;
    }, delayDuration);
  }, [delayDuration, setOpen]);
  return React39.useEffect(() => () => {
    openTimerRef.current && (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
    TooltipContextProvider,
    {
      scope: __scopeTooltip,
      contentId: contentIdState ?? generatedContentId,
      setContentId,
      open,
      stateAttribute,
      trigger,
      onTriggerChange: setTrigger,
      onTriggerEnter: React39.useCallback(() => {
        providerContext.isOpenDelayedRef.current ? handleDelayedOpen() : handleOpen();
      }, [providerContext.isOpenDelayedRef, handleDelayedOpen, handleOpen]),
      onTriggerLeave: React39.useCallback(() => {
        disableHoverableContent ? handleClose() : (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
      }, [handleClose, disableHoverableContent]),
      onOpen: handleOpen,
      onClose: handleClose,
      disableHoverableContent,
      children
    }
  ) });
}, "Tooltip"), TRIGGER_NAME4 = "TooltipTrigger", TooltipTrigger = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name29(function(props, forwardedRef) {
    let { __scopeTooltip, ...triggerProps } = props, context = useTooltipContext(TRIGGER_NAME4, __scopeTooltip), providerContext = useTooltipProviderContext(TRIGGER_NAME4, __scopeTooltip), popperScope = usePopperScope3(__scopeTooltip), ref = React39.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref, context.onTriggerChange), isPointerDownRef = React39.useRef(!1), hasPointerMoveOpenedRef = React39.useRef(!1), handlePointerUp = React39.useCallback(() => isPointerDownRef.current = !1, []);
    return React39.useEffect(() => () => document.removeEventListener("pointerup", handlePointerUp), [handlePointerUp]), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      Primitive.button,
      {
        "aria-describedby": context.open ? context.contentId : void 0,
        "data-state": context.stateAttribute,
        ...triggerProps,
        ref: composedRefs,
        onPointerMove: composeEventHandlers(props.onPointerMove, (event) => {
          event.pointerType !== "touch" && !hasPointerMoveOpenedRef.current && !providerContext.isPointerInTransitRef.current && (context.onTriggerEnter(), hasPointerMoveOpenedRef.current = !0);
        }),
        onPointerLeave: composeEventHandlers(props.onPointerLeave, () => {
          context.onTriggerLeave(), hasPointerMoveOpenedRef.current = !1;
        }),
        onPointerDown: composeEventHandlers(props.onPointerDown, () => {
          context.open && context.onClose(), isPointerDownRef.current = !0, document.addEventListener("pointerup", handlePointerUp, { once: !0 });
        }),
        onFocus: composeEventHandlers(props.onFocus, () => {
          isPointerDownRef.current || context.onOpen();
        }),
        onBlur: composeEventHandlers(props.onBlur, context.onClose),
        onClick: composeEventHandlers(props.onClick, context.onClose)
      }
    ) });
  }, "TooltipTrigger")
), PORTAL_NAME4 = "TooltipPortal", [PortalProvider4, usePortalContext4] = createTooltipContext(PORTAL_NAME4, {
  forceMount: void 0
}), TooltipPortal = /* @__PURE__ */ __name29((props) => {
  let { __scopeTooltip, forceMount, children, container } = props, context = useTooltipContext(PORTAL_NAME4, __scopeTooltip);
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(PortalProvider4, { scope: __scopeTooltip, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "TooltipPortal"), CONTENT_NAME6 = "TooltipContent", TooltipContent = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name29(function(props, forwardedRef) {
    let portalContext = usePortalContext4(CONTENT_NAME6, props.__scopeTooltip), { forceMount = portalContext.forceMount, side = "top", ...contentProps } = props, context = useTooltipContext(CONTENT_NAME6, props.__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Presence, { present: forceMount || context.open, children: context.disableHoverableContent ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TooltipContentImpl, { side, ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TooltipContentHoverable, { side, ...contentProps, ref: forwardedRef }) });
  }, "TooltipContent")
), TooltipContentHoverable = /* @__PURE__ */ React39.forwardRef(/* @__PURE__ */ __name29(function(props, forwardedRef) {
  let context = useTooltipContext(CONTENT_NAME6, props.__scopeTooltip), providerContext = useTooltipProviderContext(CONTENT_NAME6, props.__scopeTooltip), ref = React39.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [pointerGraceArea, setPointerGraceArea] = React39.useState(null), { trigger, onClose } = context, content = ref.current, { onPointerInTransitChange } = providerContext, handleRemoveGraceArea = React39.useCallback(() => {
    setPointerGraceArea(null), onPointerInTransitChange(!1);
  }, [onPointerInTransitChange]), handleCreateGraceArea = React39.useCallback(
    (event, hoverTarget) => {
      let currentTarget = event.currentTarget, exitPoint = { x: event.clientX, y: event.clientY }, exitSide = getExitSideFromRect(exitPoint, currentTarget.getBoundingClientRect()), paddedExitPoints = getPaddedExitPoints(exitPoint, exitSide), hoverTargetPoints = getPointsFromRect(hoverTarget.getBoundingClientRect()), graceArea = getHull([...paddedExitPoints, ...hoverTargetPoints]);
      setPointerGraceArea(graceArea), onPointerInTransitChange(!0);
    },
    [onPointerInTransitChange]
  );
  return React39.useEffect(() => () => handleRemoveGraceArea(), [handleRemoveGraceArea]), React39.useEffect(() => {
    if (trigger && content) {
      let handleTriggerLeave = /* @__PURE__ */ __name29((event) => handleCreateGraceArea(event, content), "handleTriggerLeave"), handleContentLeave = /* @__PURE__ */ __name29((event) => handleCreateGraceArea(event, trigger), "handleContentLeave");
      return trigger.addEventListener("pointerleave", handleTriggerLeave), content.addEventListener("pointerleave", handleContentLeave), () => {
        trigger.removeEventListener("pointerleave", handleTriggerLeave), content.removeEventListener("pointerleave", handleContentLeave);
      };
    }
  }, [trigger, content, handleCreateGraceArea, handleRemoveGraceArea]), React39.useEffect(() => {
    if (pointerGraceArea) {
      let handleTrackPointerGrace = /* @__PURE__ */ __name29((event) => {
        let target = event.target, pointerPosition = { x: event.clientX, y: event.clientY }, hasEnteredTarget = trigger?.contains(target) || content?.contains(target), isPointerOutsideGraceArea = !isPointInPolygon2(pointerPosition, pointerGraceArea);
        hasEnteredTarget ? handleRemoveGraceArea() : isPointerOutsideGraceArea && (handleRemoveGraceArea(), onClose());
      }, "handleTrackPointerGrace");
      return document.addEventListener("pointermove", handleTrackPointerGrace), () => document.removeEventListener("pointermove", handleTrackPointerGrace);
    }
  }, [trigger, content, pointerGraceArea, onClose, handleRemoveGraceArea]), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TooltipContentImpl, { ...props, ref: composedRefs });
}, "TooltipContentHoverable")), Slottable = createSlottable("TooltipContent"), TooltipContentImpl = /* @__PURE__ */ React39.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name29(function(props, forwardedRef) {
    let {
      __scopeTooltip,
      children,
      "aria-label": ariaLabel,
      id: idProp,
      onEscapeKeyDown,
      onPointerDownOutside,
      ...contentProps
    } = props, context = useTooltipContext(CONTENT_NAME6, __scopeTooltip), popperScope = usePopperScope3(__scopeTooltip), { onClose } = context;
    React39.useEffect(() => (document.addEventListener(TOOLTIP_OPEN, onClose), () => document.removeEventListener(TOOLTIP_OPEN, onClose)), [onClose]), React39.useEffect(() => {
      if (context.trigger) {
        let handleScroll2 = /* @__PURE__ */ __name29((event) => {
          event.target instanceof Node && event.target.contains(context.trigger) && onClose();
        }, "handleScroll");
        return window.addEventListener("scroll", handleScroll2, { capture: !0 }), () => window.removeEventListener("scroll", handleScroll2, { capture: !0 });
      }
    }, [context.trigger, onClose]);
    let { setContentId } = context;
    return useLayoutEffect2(() => (setContentId(idProp), () => {
      setContentId(void 0);
    }), [idProp, setContentId]), /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      DismissableLayer,
      {
        asChild: !0,
        disableOutsidePointerEvents: !1,
        onEscapeKeyDown,
        onPointerDownOutside,
        onFocusOutside: (event) => event.preventDefault(),
        onDismiss: onClose,
        children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(
          Content,
          {
            "data-state": context.stateAttribute,
            role: ariaLabel ? void 0 : "tooltip",
            id: ariaLabel ? void 0 : context.contentId,
            ...popperScope,
            ...contentProps,
            ref: forwardedRef,
            style: {
              ...contentProps.style,
              "--radix-tooltip-content-transform-origin": "var(--radix-popper-transform-origin)",
              "--radix-tooltip-content-available-width": "var(--radix-popper-available-width)",
              "--radix-tooltip-content-available-height": "var(--radix-popper-available-height)",
              "--radix-tooltip-trigger-width": "var(--radix-popper-anchor-width)",
              "--radix-tooltip-trigger-height": "var(--radix-popper-anchor-height)"
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Slottable, { children }),
              ariaLabel ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Root, { id: context.contentId, role: "tooltip", children: ariaLabel }) : null
            ]
          }
        )
      }
    );
  }, "TooltipContentImpl")
), TooltipArrow = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name29(function(props, forwardedRef) {
    let { __scopeTooltip, ...arrowProps } = props, popperScope = usePopperScope3(__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "TooltipArrow")
);
function getExitSideFromRect(point, rect) {
  let top = Math.abs(rect.top - point.y), bottom = Math.abs(rect.bottom - point.y), right = Math.abs(rect.right - point.x), left = Math.abs(rect.left - point.x);
  switch (Math.min(top, bottom, right, left)) {
    case left:
      return "left";
    case right:
      return "right";
    case top:
      return "top";
    case bottom:
      return "bottom";
    default:
      throw new Error("unreachable");
  }
}
__name29(getExitSideFromRect, "getExitSideFromRect");
function getPaddedExitPoints(exitPoint, exitSide, padding = 5) {
  let paddedExitPoints = [];
  switch (exitSide) {
    case "top":
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y + padding },
        { x: exitPoint.x + padding, y: exitPoint.y + padding }
      );
      break;
    case "bottom":
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y - padding },
        { x: exitPoint.x + padding, y: exitPoint.y - padding }
      );
      break;
    case "left":
      paddedExitPoints.push(
        { x: exitPoint.x + padding, y: exitPoint.y - padding },
        { x: exitPoint.x + padding, y: exitPoint.y + padding }
      );
      break;
    case "right":
      paddedExitPoints.push(
        { x: exitPoint.x - padding, y: exitPoint.y - padding },
        { x: exitPoint.x - padding, y: exitPoint.y + padding }
      );
      break;
  }
  return paddedExitPoints;
}
__name29(getPaddedExitPoints, "getPaddedExitPoints");
function getPointsFromRect(rect) {
  let { top, right, bottom, left } = rect;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
}
__name29(getPointsFromRect, "getPointsFromRect");
function isPointInPolygon2(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name29(isPointInPolygon2, "isPointInPolygon");
function getHull(points) {
  let newPoints = points.slice();
  return newPoints.sort((a, b) => a.x < b.x ? -1 : a.x > b.x ? 1 : a.y < b.y ? -1 : a.y > b.y ? 1 : 0), getHullPresorted(newPoints);
}
__name29(getHull, "getHull");
function getHullPresorted(points) {
  if (points.length <= 1) return points.slice();
  let upperHull = [];
  for (let i = 0; i < points.length; i++) {
    let p = points[i];
    for (; upperHull.length >= 2; ) {
      let q = upperHull[upperHull.length - 1], r = upperHull[upperHull.length - 2];
      if ((q.x - r.x) * (p.y - r.y) >= (q.y - r.y) * (p.x - r.x)) upperHull.pop();
      else break;
    }
    upperHull.push(p);
  }
  upperHull.pop();
  let lowerHull = [];
  for (let i = points.length - 1; i >= 0; i--) {
    let p = points[i];
    for (; lowerHull.length >= 2; ) {
      let q = lowerHull[lowerHull.length - 1], r = lowerHull[lowerHull.length - 2];
      if ((q.x - r.x) * (p.y - r.y) >= (q.y - r.y) * (p.x - r.x)) lowerHull.pop();
      else break;
    }
    lowerHull.push(p);
  }
  return lowerHull.pop(), upperHull.length === 1 && lowerHull.length === 1 && upperHull[0].x === lowerHull[0].x && upperHull[0].y === lowerHull[0].y ? upperHull : upperHull.concat(lowerHull);
}
__name29(getHullPresorted, "getHullPresorted");
var Provider = TooltipProvider, Root33 = Tooltip, Trigger2 = TooltipTrigger, Portal4 = TooltipPortal, Content23 = TooltipContent, Arrow24 = TooltipArrow;

// vora/packages/dsh-hub/dsh/client.source.js
var react = __toESM(require("react"), 1);

// vora/node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
var import_react4 = require("react"), defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none"
}, HugeiconsIcon = (0, import_react4.forwardRef)(({ color = "currentColor", size: size4 = 24, strokeWidth, absoluteStrokeWidth = !1, className = "", altIcon, showAlt = !1, icon, primaryColor, secondaryColor, disableSecondaryOpacity = !1, ...rest }, ref) => {
  let calculatedStrokeWidth = strokeWidth !== void 0 ? absoluteStrokeWidth ? Number(strokeWidth) * 24 / Number(size4) : strokeWidth : void 0, strokeProps = calculatedStrokeWidth !== void 0 ? {
    strokeWidth: calculatedStrokeWidth,
    stroke: "currentColor"
  } : {}, elementProps = {
    ref,
    ...defaultAttributes,
    width: size4,
    height: size4,
    color: primaryColor || color,
    className,
    ...strokeProps,
    ...rest
  }, svgChildren = [...showAlt && altIcon ? altIcon : icon].sort(([, a], [, b]) => {
    let hasOpacityA = a.opacity !== void 0;
    return b.opacity !== void 0 ? 1 : hasOpacityA ? -1 : 0;
  }).map(([tag, attrs]) => {
    let isSecondaryPath = attrs.opacity !== void 0, pathOpacity = isSecondaryPath && !disableSecondaryOpacity ? attrs.opacity : void 0, fillProps = secondaryColor ? {
      ...attrs.stroke !== void 0 ? {
        stroke: isSecondaryPath ? secondaryColor : primaryColor || color
      } : {
        fill: isSecondaryPath ? secondaryColor : primaryColor || color
      }
    } : {};
    return (0, import_react4.createElement)(tag, {
      ...attrs,
      ...strokeProps,
      ...fillProps,
      opacity: pathOpacity,
      key: attrs.key
    });
  });
  return (0, import_react4.createElement)("svg", elementProps, svgChildren);
});
HugeiconsIcon.displayName = "HugeiconsIcon";

// vora/packages/dsh-hub/dsh/client.source.js
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/AiChipIcon.js
var AiChipIcon = [
  ["path", { d: "M18.8284 18.8284C17.6569 20 15.7712 20 12 20C8.22876 20 6.34315 20 5.17157 18.8284C4 17.6569 4 15.7712 4 12C4 8.22876 4 6.34315 5.17157 5.17157C6.34315 4 8.22876 4 12 4C15.7712 4 17.6569 4 18.8284 5.17157C20 6.34315 20 8.22876 20 12C20 15.7712 20 17.6569 18.8284 18.8284Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 2V4M16 2V4M12 2V4M8 20V22M12 20V22M16 20V22M22 16H20M4 8H2M4 16H2M4 12H2M22 8H20M22 12H20", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M11.4802 7.86193C11.6587 7.37936 12.3413 7.37936 12.5198 7.86193L13.3202 10.0248C13.4325 10.3283 13.6717 10.5675 13.9752 10.6798L16.1381 11.4802C16.6206 11.6587 16.6206 12.3413 16.1381 12.5198L13.9752 13.3202C13.6717 13.4325 13.4325 13.6717 13.3202 13.9752L12.5198 16.1381C12.3413 16.6206 11.6587 16.6206 11.4802 16.1381L10.6798 13.9752C10.5675 13.6717 10.3283 13.4325 10.0248 13.3202L7.86193 12.5198C7.37936 12.3413 7.37936 11.6587 7.86193 11.4802L10.0248 10.6798C10.3283 10.5675 10.5675 10.3283 10.6798 10.0248L11.4802 7.86193Z", stroke: "currentColor", strokeWidth: "1.5", key: "2" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/ArrowDown01Icon.js
var ArrowDown01Icon = [
  ["path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Cancel01Icon.js
var Cancel01Icon = [
  ["path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/HelpCircleIcon.js
var HelpCircleIcon = [
  ["circle", { cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M9.5 9.5C9.5 8.11929 10.6193 7 12 7C13.3807 7 14.5 8.11929 14.5 9.5C14.5 10.3569 14.0689 11.1131 13.4117 11.5636C12.7283 12.0319 12 12.6716 12 13.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/HistoryIcon.js
var HistoryIcon = [
  ["path", { d: "M4.43186 14.9656C5.65759 18.4791 9.00032 21 12.9318 21C17.9024 21 21.9318 16.9706 21.9318 12C21.9318 7.02944 17.9024 3 12.9318 3C9.23111 3 5.83124 5.6756 4.62227 8.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12.9319 7V12L15.9319 14", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M8.43054 8.74363C8.43054 8.74363 4.74691 9.3026 4.1879 8.7436C3.62888 8.1846 4.18791 4.50098 4.18791 4.50098", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Mic01Icon.js
var Mic01Icon = [
  ["path", { d: "M17 7V11C17 13.7614 14.7614 16 12 16C9.23858 16 7 13.7614 7 11V7C7 4.23858 9.23858 2 12 2C14.7614 2 17 4.23858 17 7Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M17 7H14M17 11H14", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M20 11C20 15.4183 16.4183 19 12 19M12 19C7.58172 19 4 15.4183 4 11M12 19V22M12 22H15M12 22H9", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/PaintBoardIcon.js
var PaintBoardIcon = [
  ["path", { d: "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C12.8417 22 14 22.1163 14 21C14 20.391 13.6832 19.9212 13.3686 19.4544C12.9082 18.7715 12.4523 18.0953 13 17C13.6667 15.6667 14.7778 15.6667 16.4815 15.6667C17.3334 15.6667 18.3334 15.6667 19.5 15.5C21.601 15.1999 22 13.9084 22 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["circle", { cx: "9.5", cy: "8.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5", key: "1" }],
  ["circle", { cx: "16.5", cy: "9.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M7.125 15H7M7.25 15C7.25 15.1381 7.13807 15.25 7 15.25C6.86193 15.25 6.75 15.1381 6.75 15C6.75 14.8619 6.86193 14.75 7 14.75C7.13807 14.75 7.25 14.8619 7.25 15Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/PuzzleIcon.js
var PuzzleIcon = [
  ["path", { d: "M12.828 6.00096C12.9388 5.68791 12.999 5.35099 12.999 5C12.999 3.34315 11.6559 2 9.99904 2C8.34219 2 6.99904 3.34315 6.99904 5C6.99904 5.35099 7.05932 5.68791 7.17008 6.00096C4.88532 6.0093 3.66601 6.09039 2.87772 6.87868C2.08951 7.66689 2.00836 8.88603 2 11.1704C2.31251 11.06 2.64876 11 2.99904 11C4.6559 11 5.99904 12.3431 5.99904 14C5.99904 15.6569 4.6559 17 2.99904 17C2.64876 17 2.31251 16.94 2 16.8296C2.00836 19.114 2.08951 20.3331 2.87772 21.1213C3.66593 21.9095 4.88508 21.9907 7.16941 21.999C7.05908 21.6865 6.99904 21.3503 6.99904 21C6.99904 19.3431 8.34219 18 9.99904 18C11.6559 18 12.999 19.3431 12.999 21C12.999 21.3503 12.939 21.6865 12.8287 21.999C15.113 21.9907 16.3322 21.9095 17.1204 21.1213C17.9086 20.333 17.9897 19.1137 17.9981 16.829C18.3111 16.9397 18.648 17 18.999 17C20.6559 17 21.999 15.6569 21.999 14C21.999 12.3431 20.6559 11 18.999 11C18.648 11 18.3111 11.0603 17.9981 11.171C17.9897 8.88627 17.9086 7.66697 17.1204 6.87868C16.3321 6.09039 15.1128 6.0093 12.828 6.00096Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Settings02Icon.js
var Settings02Icon = [
  ["path", { d: "M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/SparklesIcon.js
var SparklesIcon = [
  ["path", { d: "M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/packages/dsh-hub/dsh/lifecycle.js
async function setPluginEnabled(name, enabled, request = fetch) {
  let managed = await request("/dsh-plugins/hub", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "toggle", name, enabled })
  });
  if (managed.status !== 501) {
    let result2 = await managed.json();
    if (!managed.ok || !result2.ok) throw Error(result2.error || "\u63D2\u4EF6\u542F\u505C\u5931\u8D25");
    let change = result2.management;
    if (change.application !== "applied") throw Error(change.application === "restart-required" ? "\u542F\u505C\u72B6\u6001\u5DF2\u4FDD\u5B58\uFF0C\u8BF7\u91CD\u542F DSH\u3002" : change.error?.message || "\u63D2\u4EF6\u542F\u505C\u672A\u5E94\u7528");
    return result2;
  }
  let response = await request("/dsh-market/toggle", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, enabled })
  });
  if (response.status === 404) throw new Error("\u63D2\u4EF6\u5E02\u573A\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5148\u542F\u7528\u63D2\u4EF6\u5E02\u573A\u3002");
  let result = await response.json();
  if (!response.ok || result.ok !== !0) throw new Error(result.error || result.reason || "\u63D2\u4EF6\u542F\u505C\u5931\u8D25");
  if (result.patchWrite?.ok === !1 || result.bundleSwitch?.ok === !1)
    throw new Error(result.patchWrite?.reason || result.bundleSwitch?.reason || "\u63D2\u4EF6\u542F\u505C\u72B6\u6001\u4FDD\u5B58\u5931\u8D25");
  if (result.restart) throw new Error("\u542F\u505C\u72B6\u6001\u5DF2\u4FDD\u5B58\uFF0C\u4F46\u672A\u80FD\u5373\u65F6\u5E94\u7528\uFF1B\u8BF7\u91CD\u542F DSH\u3002");
  return result;
}

// vora/packages/dsh-hub/dsh/preview-audio.js
var PreviewAudio = class {
  constructor(onChange, { fetchAudio = (...args) => fetch(...args), createAudio = () => new Audio(), urls = URL } = {}) {
    Object.assign(this, { onChange, fetchAudio, createAudio, urls }), this.cache = /* @__PURE__ */ new Map(), this.current = null;
  }
  stop() {
    let job = this.current;
    this.current = null, job && (job.abort.abort(), job.audio && (job.audio.onended = job.audio.onerror = null, job.audio.pause(), job.audio.removeAttribute("src"), job.audio.load()), job.url && this.urls.revokeObjectURL(job.url)), this.onChange({ phase: "idle", error: "" });
  }
  async play(path, payload) {
    this.stop();
    let job = { abort: new AbortController() };
    this.current = job, this.onChange({ phase: "loading", error: "" });
    let fail = (error) => {
      this.current === job && (this.stop(), this.onChange({ phase: "error", error: error.message || "Audio preview failed" }));
    };
    try {
      if (!/^\/(?!\/)[\w/-]+$/.test(path)) throw new Error("Invalid preview path");
      let key = path + ":" + payload, blob = this.cache.get(key);
      if (!blob) {
        let response = await this.fetchAudio(path, { method: "POST", headers: { "content-type": "application/json" }, body: payload, signal: job.abort.signal });
        if (!response.ok) {
          let body = await response.json().catch(() => ({}));
          throw new Error(body.error || "Audio preview failed (" + response.status + ")");
        }
        if (blob = await response.blob(), blob.type !== "audio/wav" || blob.size < 44 || blob.size > 2 * 1024 * 1024) throw new Error("Invalid preview audio");
        if (this.current !== job) return;
        this.cache.set(key, blob), this.cache.size > 8 && this.cache.delete(this.cache.keys().next().value);
      }
      if (this.current !== job) return;
      job.audio = this.createAudio(), job.url = this.urls.createObjectURL(blob), job.audio.src = job.url, job.audio.onended = () => {
        this.current === job && this.stop();
      }, job.audio.onerror = () => fail(new Error("Audio playback failed")), await job.audio.play(), this.current === job && this.onChange({ phase: "playing", error: "" });
    } catch (error) {
      fail(error);
    }
  }
};

// vora/packages/dsh-hub/dsh/updates-client.js
var import_react5 = require("react"), import_react_dom2 = require("react-dom");
var ROUTE = "/dsh-plugins/hub/updates", GATE_BOOT_ID = "vora-gate-boot", GATE_OPEN_ATTRIBUTE = "data-vora-gate", CARD_ANCHOR = "[data-vora-account-above]", DISMISSED_KEY = "vora-agent.update-card.dismissed", STATE_POLL_MS = 60 * 1e3, UPDATES_CSS = [
  // One entry: the version and date, the summary, then each topic.
  ".dshp-log{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}",
  ".dshp-log-entry{display:flex;flex-direction:column;padding:16px 0}",
  ".dshp-log-entry+.dshp-log-entry{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}",
  ".dshp-log-meta{display:flex;align-items:center;gap:10px;font-size:12px;line-height:18px;color:var(--dshp-text-3)}",
  ".dshp-log-version{display:inline-flex;align-items:center;height:22px;padding:0 10px;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover);color:var(--dshp-text-2);font-weight:500;font-variant-numeric:tabular-nums}",
  ".dshp-log-summary{margin:10px 0 0;font-size:13px;line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}",
  ".dshp-log-topic{display:flex;flex-direction:column;gap:4px;margin-top:16px}",
  ".dshp-log-topic-head{display:flex;align-items:baseline;justify-content:space-between;gap:16px;min-width:0}",
  ".dshp-log-title{display:flex;align-items:baseline;gap:6px;min-width:0;margin:0;font-size:14px;font-weight:600;line-height:22px;color:var(--dshp-text);overflow-wrap:anywhere}",
  ".dshp-log-emoji{flex:none;font-weight:400}",
  ".dshp-log-authors{flex:none;max-width:45%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:18px;color:var(--dshp-text-3)}",
  ".dshp-log-body{display:flex;flex-direction:column;gap:4px;font-size:13px;line-height:20px;color:var(--dshp-text-2);overflow-wrap:anywhere}",
  ".dshp-log-body p{margin:0}.dshp-log-body ul{margin:0;padding-left:18px}.dshp-log-body li+li{margin-top:2px}",
  // The 更新公告 dialog.
  ".dshp-whatsnew-scrim{position:fixed;inset:0;z-index:2147482000;background:var(--vora-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--vora-scrim-filter,none);backdrop-filter:var(--vora-scrim-filter,none)}",
  ".dshp-whatsnew{position:fixed;left:50%;top:50%;z-index:2147482001;box-sizing:border-box;display:flex;flex-direction:column;width:min(560px,calc(100vw - 32px));max-height:min(680px,calc(100vh - 32px));transform:translate(-50%,-50%);border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));border-radius:var(--vora-radius-composer,16px);background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,#fff));color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu)}",
  ".dshp-whatsnew-head{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid var(--dshp-border)}",
  ".dshp-whatsnew-title{grid-column:2;margin:0;font-size:15px;font-weight:600;line-height:22px}",
  ".dshp-whatsnew-head>:last-child{justify-self:end}",
  ".dshp-whatsnew .dshp-log{flex:1;min-height:0;overflow-y:auto;padding:4px 24px;scrollbar-width:none}.dshp-whatsnew .dshp-log::-webkit-scrollbar{display:none}",
  ".dshp-whatsnew-foot{display:flex;justify-content:center;gap:8px;padding:12px 16px 14px;border-top:1px solid var(--dshp-border)}",
  ".dshp-version-trigger{display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 8px 0 10px;border:1px solid var(--dshp-border);border-radius:var(--dshp-radius-pill);background:transparent;color:var(--dshp-text-2);font:inherit;font-size:12px;font-variant-numeric:tabular-nums;cursor:pointer;transition:background-color var(--dshp-motion-fast)}",
  ".dshp-version-trigger[data-static]{padding:0 10px;cursor:default}",
  ".dshp-version-trigger:not([data-static]):hover,.dshp-version-trigger[data-state=open]{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-version-trigger:focus{outline:none}",
  ".dshp-version-menu{z-index:2147482002;box-sizing:border-box;min-width:120px;max-height:min(320px,var(--radix-dropdown-menu-content-available-height));overflow-y:auto;padding:4px;border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);scrollbar-width:none}",
  ".dshp-version-item{display:flex;align-items:center;height:30px;padding:0 10px;border-radius:var(--dshp-radius-inner);font-size:13px;font-variant-numeric:tabular-nums;cursor:pointer;outline:none;user-select:none}",
  ".dshp-version-item[data-highlighted]{background:var(--dshp-hover)}.dshp-version-item[data-state=checked]{font-weight:600}",
  ".dshp-whatsnew-scrim[data-state=open]{animation:dshp-fade-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew-scrim[data-state=closed]{animation:dshp-fade-out 130ms cubic-bezier(.4,0,1,1) forwards}",
  ".dshp-whatsnew[data-state=open]{animation:dshp-dialog-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}.dshp-whatsnew[data-state=closed]{animation:dshp-dialog-out 130ms cubic-bezier(.4,0,1,1) forwards}",
  "@keyframes dshp-fade-in{from{opacity:0}}@keyframes dshp-fade-out{to{opacity:0}}",
  "@keyframes dshp-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px))}}@keyframes dshp-dialog-out{to{opacity:0;transform:translate(-50%,-50%) scale(.95)}}",
  "@media (prefers-reduced-motion:reduce){.dshp-whatsnew[data-state=open]{animation:dshp-fade-in 150ms linear}.dshp-whatsnew[data-state=closed]{animation:dshp-fade-out 130ms linear forwards}}",
  "[data-platform=win32] .dshp-whatsnew-scrim{-webkit-backdrop-filter:none;backdrop-filter:none}",
  ".dshp-notice-text{margin:6px 0 0;font-size:13px;line-height:20px;color:var(--dshp-text-2)}",
  ".dshp-whatsnew-plain{padding:20px 20px 0}",
  // Settings › 更新日志.
  ".dshp-update{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}",
  ".dshp-update-state{display:flex;align-items:baseline;gap:8px;min-width:0;font-size:13px;color:var(--dshp-text-2)}",
  ".dshp-update-state strong{flex:none;font-size:15px;font-weight:600;color:var(--dshp-text);font-variant-numeric:tabular-nums}",
  ".dshp-update-state span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dshp-update-state span[data-tone=warn]{color:var(--dshp-warn)}",
  ".dshp-update-actions{display:flex;flex:none;gap:8px}",
  // The update card: a floating card in the box above the account seat; the seat keeps its full width.
  ".dshp-update-card{box-sizing:border-box;display:flex;flex-direction:column;gap:4px;width:100%;padding:10px 12px 12px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);color:var(--dshp-text);box-shadow:var(--dshp-shadow-menu);transform-origin:bottom center;animation:dshp-card-in 240ms var(--vora-ease-enter,cubic-bezier(.16,1,.3,1))}",
  ".dshp-update-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;line-height:18px;color:var(--dshp-text-3);font-variant-numeric:tabular-nums}",
  ".dshp-update-card-close{display:inline-grid;place-items:center;flex:none;width:22px;height:22px;margin:-2px -4px -2px 0;padding:0;border:0;border-radius:var(--dshp-radius-sm);background:transparent;color:var(--dshp-text-3);cursor:pointer;transition:background-color var(--dshp-motion-fast),color var(--dshp-motion-fast)}",
  ".dshp-update-card-close:hover{background:var(--dshp-hover);color:var(--dshp-text)}.dshp-update-card-close:focus{outline:none}",
  ".dshp-update-card-title{margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:600;line-height:20px}",
  ".dshp-update-card-note{margin:0;font-size:12px;line-height:18px;color:var(--dshp-warn)}",
  ".dshp-update-card-actions{display:grid;grid-auto-columns:minmax(0,1fr);grid-auto-flow:column;gap:6px;margin-top:6px}",
  ".dshp-update-card-actions .dshp-btn{width:100%;min-width:0}",
  ".dshp-update-card-bar{height:3px;margin-top:8px;overflow:hidden;border-radius:var(--dshp-radius-pill);background:var(--dshp-hover)}",
  ".dshp-update-card-bar>span{display:block;height:100%;border-radius:inherit;background:var(--dshp-accent);transition:width var(--dshp-motion-base) var(--dshp-ease-move)}",
  "@keyframes dshp-card-in{from{opacity:0;transform:translateY(6px) scale(.98)}}",
  "@media (prefers-reduced-motion:reduce){.dshp-update-card{animation:dshp-fade-in 150ms linear}}",
  "[data-platform=win32] .dshp-update-card{background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,#fff));-webkit-backdrop-filter:none;backdrop-filter:none}"
].join("\n");
async function loadUpdates() {
  let response = await fetch(ROUTE), body = await response.json();
  if (!response.ok) throw Error(body.error || "\u8BFB\u53D6\u66F4\u65B0\u65E5\u5FD7\u5931\u8D25");
  return body;
}
function markSeen(version) {
  return fetch(ROUTE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "seen", version }) });
}
function requestCheck() {
  return fetch(ROUTE, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "check" }) }).then((response) => response.json()).then((body) => body.update);
}
function compareVersions(a, b) {
  let parse2 = (value) => /^\d+\.\d+\.\d+$/.test(value ?? "") ? value.split(".").map(Number) : [-1, -1, -1], left = parse2(a), right = parse2(b);
  for (let index2 = 0; index2 < 3; index2++) if (left[index2] !== right[index2]) return left[index2] - right[index2];
  return 0;
}
var desktop = () => globalThis.dshDesktop, relaunch = () => desktop()?.relaunch?.(), openInstallerUpdate = () => desktop()?.updates?.open?.(), installerBridge = () => desktop()?.protocolVersion === 1 ? desktop().updates : void 0;
function useUpdates() {
  let [state, setState] = (0, import_react5.useState)({ summary: null, error: "" });
  (0, import_react5.useEffect)(() => {
    let live = !0, read = () => loadUpdates().then((summary) => {
      live && setState({ summary, error: "" });
    }, (error) => {
      live && setState((now) => ({ ...now, error: error.message }));
    });
    read();
    let timer = setInterval(read, STATE_POLL_MS);
    return () => {
      live = !1, clearInterval(timer);
    };
  }, []);
  let check = (0, import_react5.useCallback)(() => (setState((now) => now.summary ? { ...now, summary: { ...now.summary, update: { ...now.summary.update, phase: "checking" } } } : now), requestCheck().then((update) => setState((now) => ({ ...now, summary: { ...now.summary, update } })), (error) => setState((now) => ({ ...now, error: error.message })))), []);
  return { ...state, check };
}
function useInstallerUpdate() {
  let [state, setState] = (0, import_react5.useState)(null);
  return (0, import_react5.useEffect)(() => {
    let bridge = installerBridge();
    if (bridge === void 0) return;
    let live = !0;
    bridge.status().then((value) => {
      live && setState(value);
    }, (error) => console.error("[dsh-hub] installer update:", error));
    let stop = bridge.subscribe((value) => {
      live && setState(value);
    });
    return () => {
      live = !1, stop();
    };
  }, []), state;
}
function percent(update) {
  return update.total > 0 ? Math.min(99, Math.floor(update.received / update.total * 100)) : 0;
}
function describe(update) {
  switch (update.phase) {
    case "checking":
      return { text: "\u6B63\u5728\u68C0\u67E5\u66F4\u65B0\u2026" };
    case "latest":
      return { text: "\u5DF2\u662F\u6700\u65B0\u7248\u672C", action: "check" };
    case "downloading":
      return { text: "\u6B63\u5728\u4E0B\u8F7D ".concat(update.version, " \xB7 ").concat(percent(update), "%") };
    case "ready":
      return { text: "".concat(update.version, " \u5DF2\u4E0B\u8F7D\uFF0C\u91CD\u542F\u540E\u751F\u6548"), action: "relaunch" };
    case "installer":
      return { text: "".concat(update.version, " \u9700\u8981\u65B0\u7684\u5B89\u88C5\u5305"), action: "installer" };
    case "error":
      return { text: update.error, tone: "warn", action: "check" };
    default:
      return { text: "", action: "check" };
  }
}
function updateCard(summary, installer) {
  let update = summary?.update, current = summary?.current, entryFor = (version2) => update?.entry?.version === version2 ? update.entry : null;
  if (update?.phase === "ready") return { version: update.version, entry: entryFor(update.version), action: "relaunch" };
  if (update?.phase === "downloading") return { version: update.version, entry: entryFor(update.version), progress: percent(update) };
  if (update?.phase === "installer") return { version: update.version, entry: entryFor(update.version), action: "installer" };
  let version = installer?.version;
  if (!version || !current || compareVersions(version, current) <= 0) return null;
  let base = { version, entry: entryFor(version) };
  switch (installer.phase) {
    case "available":
      return { ...base, action: "installer" };
    case "downloading":
    case "verifying":
      return { ...base, progress: Math.max(0, Math.min(100, Math.round(installer.percent ?? 0))) };
    case "ready":
      return { ...base, action: "install" };
    case "installing":
      return { ...base, progress: 100 };
    case "error":
      return { ...base, action: "retry", note: "\u66F4\u65B0\u6CA1\u6709\u5B8C\u6210" };
    default:
      return null;
  }
}
var ACTIONS = {
  check: { label: "\u68C0\u67E5\u66F4\u65B0", variant: "ghost", run: null },
  relaunch: { label: "\u91CD\u542F\u751F\u6548", variant: "primary", run: relaunch },
  installer: { label: "\u4E0B\u8F7D\u5B89\u88C5\u5305", variant: "primary", run: openInstallerUpdate },
  install: { label: "\u5B89\u88C5\u66F4\u65B0", variant: "primary", run: openInstallerUpdate },
  retry: { label: "\u91CD\u8BD5", variant: "primary", run: openInstallerUpdate }
};
function UpdateAction({ action, check }) {
  let { label, variant, run } = ACTIONS[action];
  return (0, import_react5.createElement)("button", { type: "button", className: "dshp-btn dshp-btn-sm dshp-btn-".concat(variant), onClick: () => {
    (run ?? check)?.();
  } }, label);
}
function Body({ text }) {
  let blocks = [];
  for (let line of text.split("\n").map((item) => item.trim()).filter(Boolean))
    if (line.startsWith("- ")) {
      let last = blocks.at(-1);
      last?.list ? last.items.push(line.slice(2)) : blocks.push({ list: !0, items: [line.slice(2)] });
    } else blocks.push({ list: !1, text: line });
  return (0, import_react5.createElement)("div", { className: "dshp-log-body" }, blocks.map((block, index2) => block.list ? (0, import_react5.createElement)("ul", { key: index2 }, block.items.map((item, at2) => (0, import_react5.createElement)("li", { key: at2 }, item))) : (0, import_react5.createElement)("p", { key: index2 }, block.text)));
}
var longDate = (date) => {
  let [year, month, day] = date.split("-").map(Number);
  return "".concat(year, "\u5E74").concat(month, "\u6708").concat(day, "\u65E5");
};
function Topic({ emoji, title, authors, children }) {
  return (0, import_react5.createElement)(
    "div",
    { className: "dshp-log-topic" },
    (0, import_react5.createElement)(
      "div",
      { className: "dshp-log-topic-head" },
      (0, import_react5.createElement)("h4", { className: "dshp-log-title" }, emoji ? (0, import_react5.createElement)("span", { className: "dshp-log-emoji", "aria-hidden": !0 }, emoji) : null, (0, import_react5.createElement)("span", null, title)),
      authors?.length ? (0, import_react5.createElement)("span", { className: "dshp-log-authors" }, authors.map((name) => "@" + name).join(" \xB7 ")) : null
    ),
    children
  );
}
function Entry({ entry }) {
  return (0, import_react5.createElement)(
    "li",
    { className: "dshp-log-entry" },
    (0, import_react5.createElement)(
      "div",
      { className: "dshp-log-meta" },
      (0, import_react5.createElement)("span", { className: "dshp-log-version" }, entry.version),
      (0, import_react5.createElement)("time", { dateTime: entry.date }, longDate(entry.date))
    ),
    entry.format === 2 ? [
      (0, import_react5.createElement)("p", { key: "summary", className: "dshp-log-summary" }, entry.summary),
      ...entry.sections.map((section, index2) => (0, import_react5.createElement)(
        Topic,
        { key: index2, ...section },
        (0, import_react5.createElement)("div", { className: "dshp-log-body" }, (0, import_react5.createElement)("p", null, section.detail))
      ))
    ] : (0, import_react5.createElement)(Topic, { title: entry.title }, (0, import_react5.createElement)(Body, { text: entry.body }))
  );
}
function ChangelogList({ entries }) {
  return (0, import_react5.createElement)("ul", { className: "dshp-log" }, entries.map((entry) => (0, import_react5.createElement)(Entry, { key: entry.version, entry })));
}
function VersionMenu({ entries, version, onChange }) {
  return entries.length < 2 ? (0, import_react5.createElement)("span", { className: "dshp-version-trigger", "data-static": "" }, version) : (0, import_react5.createElement)(
    dist_exports5.Root,
    { modal: !1 },
    (0, import_react5.createElement)(
      dist_exports5.Trigger,
      { className: "dshp-version-trigger", "aria-label": "\u9009\u62E9\u7248\u672C" },
      version,
      (0, import_react5.createElement)(HugeiconsIcon, { icon: ArrowDown01Icon, size: 12, strokeWidth: 1.5, "aria-hidden": !0 })
    ),
    (0, import_react5.createElement)(
      dist_exports5.Portal,
      null,
      (0, import_react5.createElement)(
        dist_exports5.Content,
        { className: "dshp-version-menu", align: "end", sideOffset: 6, collisionPadding: 12 },
        (0, import_react5.createElement)(
          dist_exports5.RadioGroup,
          { value: version, onValueChange: onChange },
          entries.map((entry) => (0, import_react5.createElement)(dist_exports5.RadioItem, { key: entry.version, value: entry.version, className: "dshp-version-item" }, entry.version))
        )
      )
    )
  );
}
function Announcement({ entries, initial, onClose, actions }) {
  let [version, setVersion] = (0, import_react5.useState)(initial), entry = entries.find((item) => item.version === version) ?? entries[0];
  return (0, import_react5.createElement)(
    dist_exports.Root,
    { open: !0, onOpenChange: (open) => {
      open || onClose();
    } },
    (0, import_react5.createElement)(
      dist_exports.Portal,
      null,
      (0, import_react5.createElement)(dist_exports.Overlay, { className: "dshp-whatsnew-scrim" }),
      (0, import_react5.createElement)(
        dist_exports.Content,
        { className: "dshp-whatsnew", "aria-describedby": void 0, onPointerDownOutside: (event) => event.preventDefault(), onOpenAutoFocus: (event) => event.preventDefault() },
        (0, import_react5.createElement)(
          "div",
          { className: "dshp-whatsnew-head" },
          (0, import_react5.createElement)(dist_exports.Title, { className: "dshp-whatsnew-title" }, "\u66F4\u65B0\u516C\u544A"),
          (0, import_react5.createElement)(VersionMenu, { entries, version: entry.version, onChange: setVersion })
        ),
        (0, import_react5.createElement)(ChangelogList, { entries: [entry] }),
        (0, import_react5.createElement)("div", { className: "dshp-whatsnew-foot" }, actions)
      )
    )
  );
}
function UpdatesSection({ renderSlot }) {
  let { summary, error, check } = useUpdates(), update = summary?.update, line = update && update.phase !== "off" ? describe(update) : null;
  return (0, import_react5.createElement)(
    "div",
    { className: "dshp-section" },
    (0, import_react5.createElement)("h2", { className: "dshp-heading" }, "\u66F4\u65B0\u65E5\u5FD7"),
    error ? (0, import_react5.createElement)("p", { className: "dshp-alert", role: "alert" }, error) : null,
    summary ? (0, import_react5.createElement)(
      "div",
      { className: "dshp-update" },
      (0, import_react5.createElement)(
        "div",
        { className: "dshp-update-state", "aria-live": "polite" },
        "\u5F53\u524D\u7248\u672C",
        (0, import_react5.createElement)("strong", null, summary.current),
        line?.text ? (0, import_react5.createElement)("span", { "data-tone": line.tone }, line.text) : null
      ),
      line?.action ? (0, import_react5.createElement)("div", { className: "dshp-update-actions" }, (0, import_react5.createElement)(UpdateAction, { action: line.action, check })) : null
    ) : null,
    (0, import_react5.createElement)("div", { className: "dshp-update-items" }, renderSlot("settings.updates.item", {})),
    summary ? (0, import_react5.createElement)("section", { "aria-label": "\u66F4\u65B0\u65E5\u5FD7" }, (0, import_react5.createElement)(ChangelogList, { entries: summary.entries })) : null
  );
}
function useGateClear() {
  let clear = () => document.getElementById(GATE_BOOT_ID) === null && !document.documentElement.hasAttribute(GATE_OPEN_ATTRIBUTE), [isClear, setClear] = (0, import_react5.useState)(clear);
  return (0, import_react5.useEffect)(() => {
    let observer = new MutationObserver(() => setClear(clear()));
    return observer.observe(document.documentElement, { attributes: !0, attributeFilter: [GATE_OPEN_ATTRIBUTE] }), observer.observe(document.body, { childList: !0 }), setClear(clear()), () => observer.disconnect();
  }, []), isClear;
}
function WhatsNew() {
  let [summary, setSummary] = (0, import_react5.useState)(null), [open, setOpen] = (0, import_react5.useState)(!0), gateClear = useGateClear();
  if ((0, import_react5.useEffect)(() => {
    let live = !0;
    return loadUpdates().then((value) => {
      live && setSummary(value);
    }, (error) => console.error("[dsh-hub] changelog:", error)), () => {
      live = !1;
    };
  }, []), !open || !summary || summary.unseen.length === 0 || !gateClear) return null;
  let close = () => {
    setOpen(!1), markSeen(summary.current).catch((error) => console.error("[dsh-hub] changelog seen:", error));
  };
  return (0, import_react5.createElement)(Announcement, {
    entries: summary.entries,
    initial: summary.unseen[0].version,
    onClose: close,
    actions: (0, import_react5.createElement)(dist_exports.Close, { className: "dshp-btn dshp-btn-sm dshp-btn-ghost" }, "\u6211\u77E5\u9053\u4E86")
  });
}
function useCardAnchor() {
  let [anchor, setAnchor] = (0, import_react5.useState)(() => document.querySelector(CARD_ANCHOR));
  return (0, import_react5.useEffect)(() => {
    let find = () => setAnchor(document.querySelector(CARD_ANCHOR)), observer = new MutationObserver(find);
    return observer.observe(document.body, { childList: !0, subtree: !0 }), find(), () => observer.disconnect();
  }, []), anchor;
}
function readDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}
function UpdateNotice() {
  let { summary } = useUpdates(), installer = useInstallerUpdate(), anchor = useCardAnchor(), gateClear = useGateClear(), [dismissed, setDismissed] = (0, import_react5.useState)(readDismissed), [details, setDetails] = (0, import_react5.useState)(!1), update = summary?.update;
  if (!gateClear) return null;
  if (update?.required && (update.phase === "ready" || update.phase === "installer")) {
    let installerNeeded = update.phase === "installer";
    return (0, import_react5.createElement)(
      dist_exports.Root,
      { open: !0 },
      (0, import_react5.createElement)(
        dist_exports.Portal,
        null,
        (0, import_react5.createElement)(dist_exports.Overlay, { className: "dshp-whatsnew-scrim" }),
        (0, import_react5.createElement)(
          dist_exports.Content,
          { className: "dshp-whatsnew dshp-whatsnew-plain", "aria-describedby": void 0, onEscapeKeyDown: (event) => event.preventDefault(), onPointerDownOutside: (event) => event.preventDefault() },
          (0, import_react5.createElement)(dist_exports.Title, { className: "dshp-whatsnew-title" }, installerNeeded ? "\u9700\u8981\u66F4\u65B0 Vora Agent" : "\u91CD\u542F\u4EE5\u5B8C\u6210\u66F4\u65B0"),
          (0, import_react5.createElement)("p", { className: "dshp-notice-text" }, installerNeeded ? "\u5F53\u524D\u7248\u672C\u5DF2\u505C\u6B62\u652F\u6301\uFF0C\u8BF7\u4E0B\u8F7D ".concat(update.version, " \u7684\u5B89\u88C5\u5305\uFF0C\u88C5\u597D\u540E\u7EE7\u7EED\u4F7F\u7528\u3002") : "".concat(update.version, " \u5DF2\u4E0B\u8F7D\u597D\uFF0C\u8FD9\u4E00\u7248\u5FC5\u987B\u91CD\u542F\u540E\u624D\u80FD\u7EE7\u7EED\u4F7F\u7528\u3002")),
          (0, import_react5.createElement)("div", { className: "dshp-whatsnew-foot" }, (0, import_react5.createElement)(UpdateAction, { action: installerNeeded ? "installer" : "relaunch" }))
        )
      )
    );
  }
  let card = updateCard(summary, installer);
  if (!card || dismissed === card.version) return null;
  let dismiss = () => {
    setDismissed(card.version);
    try {
      localStorage.setItem(DISMISSED_KEY, card.version);
    } catch (error) {
      console.error("[dsh-hub] update card:", error);
    }
  }, first = card.entry?.format === 2 ? card.entry.sections[0] : null, title = first ? "".concat(first.emoji, " ").concat(first.title) : card.entry?.title ?? "Vora Agent ".concat(card.version), view = (0, import_react5.createElement)(
    "section",
    { className: "dshp-update-card", role: "status", "aria-label": "\u65B0\u7248\u672C ".concat(card.version) },
    (0, import_react5.createElement)(
      "div",
      { className: "dshp-update-card-head" },
      (0, import_react5.createElement)("span", null, card.progress === void 0 ? "\u65B0\u7248\u672C ".concat(card.version) : "\u6B63\u5728\u4E0B\u8F7D ".concat(card.version, " \xB7 ").concat(card.progress, "%")),
      (0, import_react5.createElement)(
        dist_exports8.Provider,
        { delayDuration: 300 },
        (0, import_react5.createElement)(
          dist_exports8.Root,
          null,
          (0, import_react5.createElement)(
            dist_exports8.Trigger,
            { asChild: !0 },
            (0, import_react5.createElement)(
              "button",
              { type: "button", className: "dshp-update-card-close", "aria-label": "\u6682\u4E0D\u66F4\u65B0", onClick: dismiss },
              (0, import_react5.createElement)(HugeiconsIcon, { icon: Cancel01Icon, size: 14, strokeWidth: 1.5, "aria-hidden": !0 })
            )
          ),
          (0, import_react5.createElement)(dist_exports8.Portal, null, (0, import_react5.createElement)(dist_exports8.Content, { className: "dshp-tooltip", side: "top", sideOffset: 6 }, "\u6682\u4E0D\u66F4\u65B0"))
        )
      )
    ),
    (0, import_react5.createElement)("p", { className: "dshp-update-card-title" }, title),
    card.note ? (0, import_react5.createElement)("p", { className: "dshp-update-card-note" }, card.note) : null,
    card.progress !== void 0 ? (0, import_react5.createElement)("div", { className: "dshp-update-card-bar", role: "progressbar", "aria-valuenow": card.progress, "aria-valuemin": 0, "aria-valuemax": 100 }, (0, import_react5.createElement)("span", { style: { width: "".concat(card.progress, "%") } })) : (0, import_react5.createElement)(
      "div",
      { className: "dshp-update-card-actions" },
      card.entry ? (0, import_react5.createElement)("button", { type: "button", className: "dshp-btn dshp-btn-sm dshp-btn-ghost", onClick: () => setDetails(!0) }, "\u8BE6\u60C5") : null,
      card.action ? (0, import_react5.createElement)(UpdateAction, { action: card.action }) : null
    )
  );
  return (0, import_react5.createElement)(
    import_react5.Fragment,
    null,
    anchor ? (0, import_react_dom2.createPortal)(view, anchor) : null,
    details && card.entry ? (0, import_react5.createElement)(Announcement, {
      entries: [card.entry],
      initial: card.version,
      onClose: () => setDetails(!1),
      actions: [
        (0, import_react5.createElement)(dist_exports.Close, { key: "later", className: "dshp-btn dshp-btn-sm dshp-btn-ghost" }, "\u7A0D\u540E"),
        card.action ? (0, import_react5.createElement)(UpdateAction, { key: "act", action: card.action }) : null
      ]
    }) : null
  );
}

// vora/packages/dsh-hub/dsh/client.source.js
var h3 = react.createElement, useEffect24 = react.useEffect, useState23 = react.useState, useRef22 = react.useRef, PLUGIN_GROUPS = [
  ["apps", "\u63D2\u4EF6\u5E94\u7528", function(plugin) {
    return plugin.layer === "product";
  }],
  ["extensions", "\u6269\u5C55\u80FD\u529B", function(plugin) {
    return plugin.layer !== "product";
  }]
];
function panelSlotFor(placement) {
  return placement === "plugins" ? "dsh-plugins.panel" : "dsh-plugins.panel." + placement;
}
var SECTION_ICONS = {
  general: Settings02Icon,
  appearance: PaintBoardIcon,
  personalization: SparklesIcon,
  models: AiChipIcon,
  voice: Mic01Icon,
  plugins: PuzzleIcon,
  "vora-updates": HistoryIcon
}, PLUGIN_TITLES = {
  assistant: "\u4E2A\u4EBA\u52A9\u7406",
  "dsh-call": "\u8BED\u97F3\u901A\u8BDD",
  "dsh-workbench": "\u5DE5\u4F5C\u53F0",
  "dsh-content": "\u5185\u5BB9\u8FD0\u8425",
  "dsh-health": "\u5065\u8EAB\u996E\u98DF",
  "dsh-news": "\u8D44\u8BAF\u70ED\u70B9",
  home: "\u7C73\u5BB6\u667A\u80FD\u5BB6\u5C45",
  "agent-desktop": "\u684C\u9762\u63A7\u5236",
  "dsh-remote": "\u624B\u673A\u4E92\u8054",
  theme: "Vora \u4E3B\u9898",
  xiaohongshu: "\u5C0F\u7EA2\u4E66",
  douyin: "\u6296\u97F3"
}, NS = "dsh-plugins", zh = {
  tab: "Vora \u63D2\u4EF6",
  voice: "\u8BED\u97F3\u901A\u8BDD",
  voiceSwitch: "\u5F00\u542F\u8BED\u97F3\u901A\u8BDD",
  voiceNotReadyHint: "\u8BED\u97F3\u901A\u8BDD\u4E0E\u89D2\u8272\u4E92\u52A8\u6682\u672A\u5F00\u653E\uFF0C\u656C\u8BF7\u671F\u5F85",
  updates: "\u66F4\u65B0\u65E5\u5FD7",
  notifications: "\u901A\u77E5",
  notificationsHint: "\u4EFB\u52A1\u5B8C\u6210\u3001\u4F19\u4F34\u6D88\u606F\u65F6\u63D0\u9192\u4F60",
  notReady: "\u6682\u672A\u5F00\u653E",
  notInstalled: "\u672A\u5B89\u88C5",
  themeHint: "\u5173\u95ED\u540E\u56DE\u5230 DSH \u5B98\u65B9\u5916\u89C2",
  assistantRules: "Vora \u4E3B\u4EFB\u52A1\u4E0E\u4F19\u4F34",
  empty: "\u672A\u53D1\u73B0\u5DF2\u5B89\u88C5\u7684 Vora \u63D2\u4EF6\u3002",
  errorPrefix: "\u52A0\u8F7D\u5931\u8D25\uFF1A",
  loading: "\u52A0\u8F7D\u4E2D\u2026",
  enabled: "\u5DF2\u542F\u7528",
  disabled: "\u5DF2\u7981\u7528",
  phaseActive: "\u8FD0\u884C\u4E2D",
  phaseFailed: "\u5F02\u5E38",
  phasePending: "\u7B49\u5F85\u4E2D",
  phaseLoading: "\u52A0\u8F7D\u4E2D",
  phaseUnloading: "\u5378\u8F7D\u4E2D",
  versionUnknown: "\u672A\u77E5\u7248\u672C",
  descriptionEmpty: "",
  toggleEnable: "\u542F\u7528",
  toggleDisable: "\u7981\u7528",
  apiKey: "API \u5BC6\u94A5",
  apiKeyStored: "\u5DF2\u4FDD\u5B58\uFF0C\u7559\u7A7A\u4E0D\u6539\u52A8",
  apiKeyUnset: "\u672A\u8BBE\u7F6E",
  saving: "\u4FDD\u5B58\u4E2D\u2026",
  saved: "\u5DF2\u4FDD\u5B58",
  unsaved: "\u672A\u4FDD\u5B58",
  retry: "\u91CD\u8BD5",
  restoreDefaults: "\u6062\u590D\u9ED8\u8BA4",
  confirmRestoreDefaults: "\u786E\u8BA4\u6062\u590D\u9ED8\u8BA4",
  restoreFieldDefault: "\u6062\u590D\u9ED8\u8BA4",
  invalidInteger: "\u8BF7\u8F93\u5165\u6574\u6570",
  invalidFormat: "\u683C\u5F0F\u4E0D\u6B63\u786E",
  outOfRange: "\u53D6\u503C\u8303\u56F4 {min}\u2013{max}",
  zeroOrMin: "\u586B 0\uFF0C\u6216\u4E0D\u5C0F\u4E8E {min}",
  invalidFields: "\u6709\u5B57\u6BB5\u672A\u901A\u8FC7\u6821\u9A8C\uFF0C\u4FEE\u6B63\u540E\u81EA\u52A8\u4FDD\u5B58",
  field: "\u5B57\u6BB5",
  searchOptions: "\u641C\u7D22\u97F3\u8272",
  noOptions: "\u65E0\u5339\u914D\u9879",
  preview: "\u8BD5\u542C",
  stopPreview: "\u505C\u6B62",
  previousPreview: "\u4E0A\u4E00\u4E2A",
  nextPreview: "\u4E0B\u4E00\u4E2A",
  previewLoading: "\u751F\u6210\u8BD5\u542C\u4E2D\u2026",
  previewPlaying: "\u6B63\u5728\u8BD5\u542C",
  previewHint: "",
  open: "\u5C55\u5F00",
  close: "\u6536\u8D77",
  unknownField: "\u672A\u77E5\u5B57\u6BB5"
}, en = {
  tab: "Vora plugins",
  voice: "Voice calls",
  voiceSwitch: "Turn on voice calls",
  voiceNotReadyHint: "Voice calls and character interaction are coming soon.",
  updates: "Changelog",
  notifications: "Notifications",
  notificationsHint: "Alerts when a task finishes or a partner messages you",
  notReady: "Not available yet",
  notInstalled: "Not installed",
  themeHint: "Turn off to return to the official DSH look",
  assistantRules: "Vora main task and partners",
  empty: "No Vora plugins found.",
  errorPrefix: "Failed to load: ",
  loading: "Loading\u2026",
  enabled: "Enabled",
  disabled: "Disabled",
  phaseActive: "Active",
  phaseFailed: "Failed",
  phasePending: "Pending",
  phaseLoading: "Loading",
  phaseUnloading: "Unloading",
  versionUnknown: "unknown version",
  descriptionEmpty: "",
  toggleEnable: "Enable",
  toggleDisable: "Disable",
  apiKey: "API key",
  apiKeyStored: "stored, leave empty to keep",
  apiKeyUnset: "not set",
  saving: "Saving\u2026",
  saved: "Saved",
  unsaved: "Unsaved",
  retry: "Retry",
  restoreDefaults: "Restore defaults",
  confirmRestoreDefaults: "Confirm restore",
  restoreFieldDefault: "Restore default",
  invalidInteger: "Enter a whole number",
  invalidFormat: "Invalid format",
  outOfRange: "Allowed range {min}\u2013{max}",
  zeroOrMin: "Enter 0 or at least {min}",
  invalidFields: "Fix the highlighted fields; they save automatically",
  field: "Field",
  searchOptions: "Search options",
  noOptions: "No matching options.",
  preview: "Preview",
  stopPreview: "Stop",
  previousPreview: "Previous",
  nextPreview: "Next",
  previewLoading: "Generating preview\u2026",
  previewPlaying: "Playing preview",
  previewHint: "",
  open: "Expand",
  close: "Collapse",
  unknownField: "Unknown field"
}, SETTINGS_CSS = [
  ".dshp-section,.dshp-pref-row,.dshp-select-popover,.dshp-tooltip,.dshp-whatsnew,.dshp-update-card,.dshp-version-menu{--dshp-accent:var(--vora-accent,var(--dsw-alias-state-business-primary,#3b76f6));--dshp-on-accent:var(--vora-on-accent,#fff);--dshp-text:var(--vora-ink,var(--dsw-alias-label-primary));--dshp-text-2:var(--vora-muted,var(--dsw-alias-label-secondary));--dshp-text-3:var(--vora-faint,var(--dsw-alias-label-tertiary,rgba(127,127,127,.8)));--dshp-border:var(--vora-line,var(--dsw-alias-border-l1,rgba(127,127,127,.22)));--dshp-border-strong:var(--vora-line-strong,var(--dsw-alias-border-l2,rgba(127,127,127,.34)));--dshp-ground:var(--vora-elevate,var(--dsw-alias-bg-layer-2,#fff));--dshp-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08)));--dshp-switch-off:var(--vora-line-strong,var(--dsw-alias-interactive-bg-hover-accent,rgba(127,127,127,.28)));--dshp-danger:var(--vora-error,var(--dsw-alias-state-error-primary,#d73a49));--dshp-ok:var(--vora-success,var(--dsw-alias-state-success-primary,#2a9d63));--dshp-warn:var(--vora-warning,var(--dsw-alias-state-warn-label,var(--dshp-text-2)));--dshp-primary-fill:var(--vora-primary,var(--dsw-alias-button-primary-fill,#171c26));--dshp-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));--dshp-primary-pressed:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));--dshp-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,#fff));--dshp-tooltip-bg:var(--vora-ink,var(--dsw-alias-tooltip-bg,#2e3440));--dshp-tooltip-text:var(--vora-canvas,var(--dsw-static-neutral-bluish-00,#fff));--dshp-radius-pill:var(--vora-radius-full,9999px);--dshp-radius-action:var(--vora-radius-button,var(--dsw-radius-sm,8px));--dshp-radius-inner:var(--vora-radius-input,8px);--dshp-radius-sm:var(--vora-radius-sm,8px);--dshp-radius-card:var(--vora-radius-card,12px);--dshp-motion-instant:80ms;--dshp-motion-fast:var(--vora-duration-feedback,150ms);--dshp-motion-base:200ms;--dshp-ease-out:cubic-bezier(.16,1,.3,1);--dshp-ease-move:cubic-bezier(.4,0,.2,1);--dshp-float-surface:var(--vora-glass-panel,var(--dsw-specific-menu,var(--dsw-alias-bg-layer-1,#fff)));--dshp-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));--dshp-shadow-menu:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 12px 32px rgba(0,0,0,.18)))}",
  ".dshp-section{max-width:720px;color:var(--dshp-text);display:flex;flex-direction:column;gap:14px}",
  ".dshp-heading{margin:0;font-size:18px;font-weight:600;line-height:1.4}",
  ".dshp-panel{min-width:0;display:flex;flex-direction:column;gap:12px}",
  ".dshp-layer{display:flex;flex-direction:column;gap:8px;margin-top:6px}.dshp-layer-heading{margin:0;padding:0 2px;font-size:12px;font-weight:600;color:var(--dshp-text-3);letter-spacing:.02em}",
  ".dshp-empty,.dshp-note{color:var(--dshp-text-3);margin:0;font-size:12px;line-height:1.5}.dshp-empty{font-size:13px}",
  ".dshp-alert{margin:0;padding:8px 12px;border-radius:var(--dshp-radius-inner);background:color-mix(in srgb,var(--dshp-danger) 9%,transparent);color:var(--dshp-danger);font-size:12px;line-height:1.5;overflow-wrap:anywhere}",
  // Card: the header row carries identity, the form actions and the enable switch; it sticks while the form scrolls.
  ".dshp-card{border:1px solid var(--dshp-border);background:transparent;border-radius:var(--dshp-radius-card);transition:border-color var(--dshp-motion-fast)}",
  ".dshp-card[data-open=true]{border-color:var(--dshp-border-strong)}",
  ".dshp-card-header{display:flex;align-items:center;flex-wrap:wrap;column-gap:12px;row-gap:8px;min-height:48px;padding:8px 16px;box-sizing:border-box;border-radius:inherit}",
  ".dshp-card[data-open=true] .dshp-card-header{position:sticky;top:0;z-index:2;background:var(--dshp-ground);border-radius:var(--dshp-radius-card) var(--dshp-radius-card) 0 0}",
  ".dshp-card-lead{flex:1 1 220px;min-width:0;display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;min-height:32px}.dshp-card-lead[data-clickable=true]{cursor:pointer}",
  ".dshp-row-main{min-width:0;display:flex;align-items:center;gap:8px}",
  ".dshp-card-trail{display:flex;align-items:center;gap:12px;flex:none;margin-left:auto}",
  ".dshp-card-toggle{appearance:none;display:grid;place-items:center;flex:none;width:28px;height:28px;padding:0;border:0;border-radius:var(--dshp-radius-inner);background:none;color:var(--dshp-text-3);font:inherit}",
  "button.dshp-card-toggle{cursor:pointer}button.dshp-card-toggle:hover{background:var(--dshp-hover);color:var(--dshp-text)}",
  ".dshp-card-hint{flex-basis:100%;color:var(--dshp-text-3);font-size:12px;line-height:1.5}",
  // A row on a host page (通用 › 通知) matches the host's own preference rows.
  ".dshp-pref-row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}",
  ".dshp-pref-title{display:flex;align-items:center;gap:8px;font-size:14px;line-height:20px}",
  ".dshp-pref-hint{margin-top:4px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}",
  ".dshp-pref-row[aria-disabled=true] .dshp-pref-title,.dshp-pref-row[aria-disabled=true] .dshp-pref-hint{opacity:.55}",
  ".dshp-appearance{padding:16px 0}",
  ".dshp-row-name{font-size:14px;font-weight:600;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
  ".dshp-badge{white-space:nowrap;background:var(--dshp-hover);color:var(--dshp-text-2);border-radius:var(--dshp-radius-pill);padding:1px 8px;font-size:11px;font-weight:500;line-height:17px;flex:none}",
  ".dshp-badge-bad{background:color-mix(in srgb,var(--dshp-danger) 14%,transparent);color:var(--dshp-danger)}",
  '.dshp-unsaved{display:inline-flex;align-items:center;gap:5px;flex:none;color:var(--dshp-text-2);font-size:11px;font-weight:500;line-height:17px}.dshp-unsaved::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--dshp-accent)}',
  ".dshp-chevron{flex:none;transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}.dshp-card[data-open=true] .dshp-chevron{transform:rotate(180deg)}",
  ".dshp-card-status{color:var(--dshp-text-3);font-size:12px;line-height:1.5;white-space:nowrap}.dshp-card-status:empty{display:none}",
  ".dshp-card-alert{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 16px 8px}",
  ".dshp-card-body{border-top:1px solid var(--dshp-border);margin:0 16px;padding:4px 0 12px}",
  // Fields
  ".dshp-field{display:flex;flex-direction:column;gap:6px;padding:10px 0}",
  ".dshp-field[data-inline=true]{flex-direction:row;align-items:center;justify-content:space-between;gap:6px 16px;min-height:44px;padding:6px 0;flex-wrap:wrap}",
  ".dshp-field+.dshp-field{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}",
  ".dshp-field-head{display:flex;align-items:center;justify-content:space-between;gap:8px}",
  ".dshp-field-label{display:flex;align-items:center;gap:4px;color:var(--dshp-text);font-size:13px;font-weight:500;line-height:1.5}",
  ".dshp-help{appearance:none;display:inline-grid;place-items:center;width:20px;height:20px;padding:0;border:0;border-radius:50%;background:none;color:var(--dshp-text-3);cursor:help;flex:none}.dshp-help:hover,.dshp-help[data-state=delayed-open],.dshp-help[data-state=instant-open]{color:var(--dshp-text)}",
  // Matches the official tooltip bubble; it portals above the settings overlay.
  ".dshp-tooltip{z-index:1002;box-sizing:border-box;max-width:min(320px,calc(100vw - 24px));padding:6px 10px;border-radius:var(--dshp-radius-sm);background:var(--dshp-tooltip-bg);color:var(--dshp-tooltip-text);font-size:12px;font-weight:500;line-height:18px;white-space:pre-line;box-shadow:var(--dshp-shadow-menu)}",
  ".dshp-row-value{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;min-width:0;margin-left:auto}",
  ".dshp-row-text{color:var(--dshp-text-2);font-size:12px;line-height:1.5;font-variant-numeric:tabular-nums}.dshp-row-text[data-tone=ok]{color:var(--dshp-ok)}.dshp-row-text[data-tone=warn]{color:var(--dshp-warn)}",
  ".dshp-field[data-inline=true]>.dshp-field-label{flex:1;min-width:140px}",
  ".dshp-field[data-inline=true]>.dshp-input,.dshp-field[data-inline=true]>.dshp-select-root,.dshp-field[data-inline=true]>.dshp-range,.dshp-row-value>.dshp-range{width:min(260px,100%);flex:none}",
  ".dshp-field-error{color:var(--dshp-danger);font-size:12px;line-height:1.5;flex-basis:100%;text-align:right}",
  ".dshp-input,.dshp-textarea{border:1px solid var(--dshp-border-strong);background:transparent;font:inherit;color:var(--dshp-text);border-radius:var(--dshp-radius-inner);font-size:13px;line-height:1.5;box-sizing:border-box;width:100%}",
  ".dshp-input{height:32px;padding:0 14px;border-radius:var(--dshp-radius-action)}",
  ".dshp-textarea{min-height:84px;padding:8px 12px;resize:vertical;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;tab-size:2}",
  ".dshp-input::placeholder,.dshp-textarea::placeholder{color:var(--dshp-text-3)}",
  // Number fields show no browser spinner (U-001); the value is typed and checked against the declared range.
  ".dshp-input[type=number]{-moz-appearance:textfield;appearance:textfield}.dshp-input[type=number]::-webkit-inner-spin-button,.dshp-input[type=number]::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}",
  ".dshp-input,.dshp-textarea{transition:border-color var(--dshp-motion-fast)}.dshp-input:focus,.dshp-textarea:focus{border-color:var(--dshp-text-2)}",
  ".dshp-input[aria-invalid=true],.dshp-textarea[aria-invalid=true]{border-color:var(--dshp-danger)}",
  ".dshp-range{display:flex;align-items:center;gap:12px}.dshp-range input{flex:1;min-width:0;accent-color:var(--dshp-accent)}.dshp-range output{min-width:56px;text-align:right;font-size:12px;color:var(--dshp-text-2);font-variant-numeric:tabular-nums}",
  // Groups are disclosure rows on the card, not boxes sunk into it (U-101): transparent, set off by the row line.
  ".dshp-config-group{border-top:1px solid var(--dshp-border)}",
  // The disclosure marker is our own chevron, not the browser's triangle (U-001).
  ".dshp-config-group summary{display:flex;align-items:center;gap:8px;list-style:none;cursor:pointer;font-size:13px;font-weight:600;padding:14px 0;color:var(--dshp-text);user-select:none;border-radius:var(--dshp-radius-inner)}.dshp-config-group summary::-webkit-details-marker{display:none}",
  '.dshp-config-group summary::before{content:"";flex:none;width:5px;height:5px;margin:0 2px;border-right:1.5px solid var(--dshp-text-3);border-bottom:1.5px solid var(--dshp-text-3);transform:rotate(-45deg);transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}.dshp-config-group[open]>summary::before{transform:rotate(45deg)}',
  ".dshp-config-group[open]>summary{border-bottom:1px solid var(--dshp-border)}",
  // Switch
  ".dshp-switch{appearance:none;font:inherit;cursor:pointer;border:none;background:none;padding:0;position:relative;width:36px;height:20px;border-radius:var(--dshp-radius-pill);flex:none}",
  ".dshp-switch-track{position:absolute;inset:0;border-radius:var(--dshp-radius-pill);background:var(--dshp-switch-off);transition:background var(--dshp-motion-fast)}",
  ".dshp-switch[aria-checked=true] .dshp-switch-track{background:var(--dshp-accent)}",
  ".dshp-switch-knob{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:var(--dshp-radius-pill);background:var(--dshp-on-accent);box-shadow:0 1px 2px rgba(0,0,0,.25);transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}",
  ".dshp-switch[aria-checked=true] .dshp-switch-knob{transform:translateX(16px)}",
  '.dshp-switch:disabled{cursor:default;opacity:.5}.dshp-switch::after{content:"";position:absolute;inset:-4px -2px;border-radius:inherit}',
  // Buttons: primary follows the official black/white primary so a 12px label keeps AA contrast on every theme.
  // Pill buttons (DESIGN.md §6.1): only the ::before face layer moves on press; label, icon and hit area stay put.
  ".dshp-btn{--dshp-btn-face:transparent;--dshp-btn-line:transparent;appearance:none;position:relative;isolation:isolate;font:inherit;cursor:pointer;border:0;border-radius:var(--dshp-radius-action);height:32px;padding:0 24px;font-size:13px;font-weight:500;line-height:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap;color:var(--dshp-text);background:none;flex:none;transition:color var(--dshp-motion-fast)}",
  '.dshp-btn::before{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;border:1px solid var(--dshp-btn-line);background:var(--dshp-btn-face);transition:inset var(--dshp-motion-instant) var(--dshp-ease-out),background-color var(--dshp-motion-fast),border-color var(--dshp-motion-fast)}',
  ".dshp-btn:active:not(:disabled)::before{inset:1px}",
  ".dshp-btn:disabled{cursor:default;opacity:.4}",
  ".dshp-btn-sm{height:28px;padding:0 12px}",
  ".dshp-btn-ghost{--dshp-btn-line:var(--dshp-border-strong)}",
  ".dshp-btn-ghost:hover:not(:disabled),.dshp-btn-quiet:hover:not(:disabled){--dshp-btn-face:var(--dshp-hover)}",
  ".dshp-btn-ghost:active:not(:disabled),.dshp-btn-quiet:active:not(:disabled){--dshp-btn-face:var(--dsw-alias-interactive-bg-active,var(--dshp-hover))}",
  ".dshp-btn-quiet{color:var(--dshp-text-2)}.dshp-btn-quiet:hover:not(:disabled){color:var(--dshp-text)}",
  ".dshp-btn-primary{--dshp-btn-face:var(--dshp-primary-fill);color:var(--dshp-on-primary)}",
  ".dshp-btn-primary:hover:not(:disabled){--dshp-btn-face:var(--dshp-primary-hover)}.dshp-btn-primary:active:not(:disabled){--dshp-btn-face:var(--dshp-primary-pressed)}",
  ".dshp-btn-danger{--dshp-btn-line:var(--dshp-border-strong);color:var(--dshp-danger)}.dshp-btn-danger:hover:not(:disabled){--dshp-btn-face:color-mix(in srgb,var(--dshp-danger) 10%,transparent)}",
  ".dshp-btn[aria-pressed=true]{--dshp-btn-face:var(--dshp-hover);--dshp-btn-line:var(--dshp-border-strong);color:var(--dshp-text)}",
  // No focus rings (DESIGN.md §6.2, U-034): only a text field marks focus, with its own 1px border.
  ".dshp-section :focus,.dshp-select-popover :focus,.dshp-section :focus-visible,.dshp-select-popover :focus-visible{outline:none}",
  // Panels contributed through dsh-plugins.panel
  ".dshp-panel-section{display:flex;flex-direction:column;padding:12px 0 0}.dshp-panel-section-head{padding-bottom:2px}.dshp-panel-section+.dshp-panel-section,.dshp-field+.dshp-panel-section{border-top:1px solid color-mix(in srgb,var(--dshp-border) 72%,transparent)}",
  ".dshp-panel-section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}",
  ".dshp-panel-section-title{display:flex;align-items:center;gap:4px;margin:0;font-size:12px;font-weight:600;line-height:1.5;color:var(--dshp-text-3);letter-spacing:.02em}",
  // Select (Radix)
  ".dshp-select-root{position:relative;display:flex;width:100%;min-width:0}",
  ".dshp-select-search{display:grid;grid-template-columns:minmax(140px,180px) minmax(0,1fr);gap:8px;min-width:0}",
  ".dshp-audio-preview{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:8px}.dshp-preview-controls{display:flex;align-items:center;flex-wrap:wrap;gap:6px}.dshp-preview-position{color:var(--dshp-text-3);font-size:12px;font-variant-numeric:tabular-nums}",
  ".dshp-select-trigger{box-sizing:border-box;display:flex;width:100%;height:32px;min-width:0;align-items:center;gap:8px;padding:0 12px 0 14px;border:1px solid var(--dshp-border-strong);border-radius:var(--dshp-radius-action);transition:background-color var(--dshp-motion-fast),border-color var(--dshp-motion-fast);background:transparent;color:var(--dshp-text);font:inherit;font-size:13px;line-height:1.5;text-align:left;cursor:pointer}",
  ".dshp-select-trigger:hover:not(:disabled){background:var(--dshp-hover)}",
  ".dshp-select-trigger:disabled{cursor:not-allowed;opacity:.48}",
  ".dshp-select-value{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".dshp-select-chevron{flex:none;color:var(--dshp-text-3);transition:transform var(--dshp-motion-base) var(--dshp-ease-move)}",
  ".dshp-select-trigger[data-state=open] .dshp-select-chevron{transform:rotate(180deg)}",
  // The body Portal must sit above DSH's settings overlay (z-index: 1000).
  ".dshp-select-popover{z-index:1001;box-sizing:border-box;width:var(--radix-select-trigger-width);max-height:var(--radix-select-content-available-height);overflow:hidden;border:0;border-radius:var(--dshp-radius-card);background:var(--dshp-float-surface);-webkit-backdrop-filter:var(--dshp-float-filter);backdrop-filter:var(--dshp-float-filter);box-shadow:var(--dshp-shadow-menu);color:var(--dshp-text);transform-origin:var(--radix-select-content-transform-origin)}",
  ".dshp-select-viewport{padding:4px}",
  ".dshp-select-option{display:flex;width:100%;min-height:34px;align-items:center;gap:8px;padding:6px 8px;border-radius:var(--dshp-radius-inner);font-size:13px;line-height:20px;cursor:pointer;user-select:none;box-sizing:border-box}",
  ".dshp-select-option[data-highlighted]{background:var(--dshp-hover);outline:none}",
  ".dshp-select-option[data-disabled]{cursor:not-allowed;opacity:.45}",
  ".dshp-select-option-label{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".dshp-select-check{width:16px;flex:none;text-align:center;color:var(--dshp-text)}",
  ".dshp-select-scroll{display:flex;height:24px;align-items:center;justify-content:center;color:var(--dshp-text-3)}",
  "@media (prefers-reduced-motion:reduce){.dshp-card,.dshp-chevron,.dshp-config-group summary::before,.dshp-switch-track,.dshp-switch-knob,.dshp-select-chevron,.dshp-btn,.dshp-btn::before,.dshp-input,.dshp-textarea,.dshp-select-trigger{transition:none}.dshp-btn:active:not(:disabled)::before{inset:0}}"
].join("\n"), cssTagId = "@dsh-plugins/dsh-hub/settings.css";
function ensureCss() {
  if (document.querySelector('style[data-plugin-css="' + cssTagId + '"]') === null) {
    var tag = document.createElement("style");
    tag.dataset.plugin = "@dsh-plugins/dsh-hub", tag.dataset.pluginCss = cssTagId, tag.textContent = SETTINGS_CSS + "\n" + UPDATES_CSS, document.head.appendChild(tag);
  }
}
function labels() {
  var lang = (document.documentElement.lang || navigator.language || "en").toLowerCase();
  return lang.indexOf("zh") === 0 ? zh : en;
}
function loadSummary() {
  return fetch("/dsh-plugins/hub").then(
    (res) => res.json().then((body) => {
      if (!res.ok) throw new Error(body.error || "load failed");
      return body;
    })
  );
}
function postAction(payload) {
  return fetch("/dsh-plugins/hub", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  }).then(
    (res) => res.json().then((body) => {
      if (!res.ok) throw new Error(body.error || "save failed");
      return body;
    })
  );
}
function supportsTextSecurity() {
  try {
    return typeof CSS == "object" && CSS !== null && typeof CSS.supports == "function" && CSS.supports("-webkit-text-security", "disc") === !0;
  } catch {
    return !1;
  }
}
function secretFieldProps() {
  return supportsTextSecurity() ? {
    type: "text",
    autoComplete: "off",
    autoCorrect: "off",
    autoCapitalize: "off",
    spellCheck: !1,
    style: { WebkitTextSecurity: "disc" }
  } : { type: "password", autoComplete: "off" };
}
function pristineFieldValue(plugin, field) {
  return field.key in plugin.config ? plugin.config[field.key] : Object.prototype.hasOwnProperty.call(field, "default") ? field.default : "";
}
function seedDraft(plugin) {
  for (var draft = {}, fields = plugin.schema ? plugin.schema.fields || [] : [], i = 0; i < fields.length; i++) {
    var field = fields[i];
    draft[field.key] = field.type === "secret" ? "" : pristineFieldValue(plugin, field);
  }
  return draft;
}
function defaultFieldValue(field) {
  return Object.prototype.hasOwnProperty.call(field, "default") ? field.default : "";
}
function sameValue(a, b) {
  return String(a) === String(b);
}
function isFieldVisible(schema, field, draft) {
  if (field.hidden === !0 || field.contextRule && schema.contextRulesHidden === !0) return !1;
  var when = field.visibleWhen;
  if (!when) return !0;
  var value = draft[when.key];
  return Array.isArray(when.in) ? when.in.includes(value) : Array.isArray(when.notIn) ? !when.notIn.includes(value) : !0;
}
function format(template, values) {
  return template.replace(/\{(\w+)\}/g, function(match, name) {
    return name in values ? String(values[name]) : match;
  });
}
function fieldError(field, value, t2) {
  if (field.type === "text" && typeof field.pattern == "string") return new RegExp(field.pattern).test(String(value).trim()) ? "" : t2.invalidFormat;
  if (field.type !== "number") return "";
  var number = typeof value == "number" ? value : String(value).trim() === "" ? NaN : Number(value);
  return Number.isSafeInteger(number) ? number < field.min || number > field.max ? format(t2.outOfRange, { min: field.min, max: field.max }) : Number.isSafeInteger(field.zeroOrMin) && number !== 0 && number < field.zeroOrMin ? format(t2.zeroOrMin, { min: field.zeroOrMin }) : "" : t2.invalidInteger;
}
function isFieldEdited(plugin, field, draft) {
  return field.type === "secret" ? draft[field.key] !== "" : !sameValue(draft[field.key], pristineFieldValue(plugin, field));
}
function configPatch(plugin, fields, draft) {
  for (var config = {}, i = 0; i < fields.length; i++) {
    var field = fields[i];
    if (isFieldEdited(plugin, field, draft)) {
      var value = draft[field.key];
      field.type === "number" ? value = Number(value) : field.emptyUsesDefault === !0 && sameValue(value, defaultFieldValue(field)) && (value = ""), config[field.key] = value;
    }
  }
  return config;
}
function defaultsDraft(fields, draft) {
  for (var next = Object.assign({}, draft), i = 0; i < fields.length; i++)
    fields[i].type !== "secret" && (next[fields[i].key] = defaultFieldValue(fields[i]));
  return next;
}
var TYPING_IDLE_MS = 600;
function apply(ctx) {
  ctx.inject(["slots", "locale", "connection"], (scope) => {
    ctx.effect(() => scope.locale.register(NS, { zh, en }), "dsh-hub: dictionaries");
    var t = scope.locale.bind(NS);
    ensureCss();
    function Switch(props) {
      var trackProps = { className: "dshp-switch-track" }, knobProps = { className: "dshp-switch-knob" };
      return h3(
        "button",
        {
          type: "button",
          role: "switch",
          "aria-checked": props.checked,
          "aria-label": props.label,
          title: props.label,
          className: "dshp-switch",
          disabled: props.disabled === !0,
          onClick: props.onToggle
        },
        h3("span", trackProps),
        h3("span", knobProps)
      );
    }
    function Select2(props) {
      var options2 = Array.isArray(props.options) ? props.options : [], valueId = props.value === void 0 || props.value === null ? "" : String(props.value), selectedIndex = options2.findIndex(function(option) {
        return String(option.value) === valueId;
      }), radixValue = selectedIndex < 0 ? "" : "option:" + selectedIndex;
      function change(nextValue) {
        var index2 = Number(nextValue.slice(7)), option = options2[index2];
        option && option.disabled !== !0 && props.onValueChange(option.value);
      }
      return h3(
        dist_exports7.Root,
        { value: radixValue, disabled: props.disabled === !0 || options2.length === 0, onValueChange: change },
        h3(
          "span",
          { className: "dshp-select-root", "data-slot": "select" },
          h3(
            dist_exports7.Trigger,
            {
              id: props.id,
              name: props.name,
              "aria-label": props.ariaLabel,
              "aria-required": props.required === !0 ? "true" : void 0,
              className: "dshp-select-trigger",
              "data-slot": "select-trigger"
            },
            // Radix drops className on Value and ItemText, so the layout classes sit on a wrapping span.
            h3("span", { className: "dshp-select-value" }, h3(dist_exports7.Value, { placeholder: props.placeholder || "\u8BF7\u9009\u62E9" })),
            h3(dist_exports7.Icon, { asChild: !0 }, h3(HugeiconsIcon, { icon: ArrowDown01Icon, size: 14, className: "dshp-select-chevron", strokeWidth: 1.5, "aria-hidden": !0 }))
          )
        ),
        h3(
          dist_exports7.Portal,
          null,
          h3(
            dist_exports7.Content,
            { className: "dshp-select-popover", position: "popper", align: "start", sideOffset: 4, collisionPadding: 12, onEscapeKeyDown: function(event) {
              event.stopPropagation();
            } },
            h3(dist_exports7.ScrollUpButton, { className: "dshp-select-scroll", "aria-hidden": !0 }, "\u2303"),
            h3(
              dist_exports7.Viewport,
              { className: "dshp-select-viewport" },
              options2.map(function(option, index2) {
                return h3(
                  dist_exports7.Item,
                  { key: "option:" + index2, value: "option:" + index2, disabled: option.disabled === !0, className: "dshp-select-option", "data-slot": "select-item" },
                  h3("span", { className: "dshp-select-option-label" }, h3(dist_exports7.ItemText, null, option.label)),
                  h3(dist_exports7.ItemIndicator, { className: "dshp-select-check", "aria-hidden": !0 }, "\u2713")
                );
              })
            ),
            h3(dist_exports7.ScrollDownButton, { className: "dshp-select-scroll", "aria-hidden": !0 }, "\u2304")
          )
        )
      );
    }
    function AudioPreview(props) {
      var playback = useState23({ phase: "idle", error: "" }), request = useState23(null), audio = useRef22(null), player = useState23(function() {
        return new PreviewAudio(playback[1], { createAudio: function() {
          return audio.current;
        } });
      })[0], payload = JSON.stringify(props.values), path = props.path;
      useEffect24(function() {
        return player.stop(), request[0] && request[0].payload === payload && player.play(path, payload), function() {
          player.stop();
        };
      }, [path, payload, request[0], player]);
      var index2 = props.options.findIndex(function(option) {
        return option.value === props.value;
      }), busy = playback[0].phase === "loading" || playback[0].phase === "playing";
      function move(offset4) {
        var option = props.options[index2 + offset4];
        if (option) {
          var values = Object.assign({}, props.values, { [props.fieldKey]: option.value });
          props.onValueChange(option.value), request[1]({ payload: JSON.stringify(values) });
        }
      }
      return h3(
        "div",
        { className: "dshp-audio-preview" },
        h3("audio", { ref: audio, preload: "none" }),
        h3(
          "div",
          { className: "dshp-preview-controls" },
          h3("button", { type: "button", className: "dshp-btn dshp-btn-ghost dshp-btn-sm", onClick: function() {
            request[1](busy ? null : { payload });
          } }, busy ? props.t.stopPreview : props.t.preview),
          h3("button", { type: "button", className: "dshp-btn dshp-btn-ghost dshp-btn-sm", disabled: index2 <= 0, onClick: function() {
            move(-1);
          } }, props.t.previousPreview),
          h3("button", { type: "button", className: "dshp-btn dshp-btn-ghost dshp-btn-sm", disabled: index2 < 0 || index2 >= props.options.length - 1, onClick: function() {
            move(1);
          } }, props.t.nextPreview),
          h3("span", { className: "dshp-preview-position" }, index2 + 1 + " / " + props.options.length)
        ),
        h3("p", { className: "dshp-note", role: "status" }, playback[0].phase === "loading" ? props.t.previewLoading : playback[0].phase === "playing" ? props.t.previewPlaying : props.t.previewHint),
        playback[0].error ? h3("p", { className: "dshp-note", role: "alert" }, playback[0].error) : null
      );
    }
    function SearchableSelect(props) {
      var search = useState23(""), query = search[0].trim().toLocaleLowerCase(), matches = props.options.filter(function(option) {
        return option.label.toLocaleLowerCase().includes(query);
      }), selected = props.options.find(function(option) {
        return option.value === props.value;
      }), options2 = selected && !matches.includes(selected) ? [selected].concat(matches) : matches;
      return h3(
        "div",
        { className: "dshp-select-search" },
        h3("input", {
          type: "search",
          className: "dshp-input",
          value: search[0],
          "aria-label": props.t.searchOptions + " \xB7 " + props.ariaLabel,
          placeholder: props.t.searchOptions,
          disabled: props.disabled === !0,
          onChange: function(event) {
            search[1](event.target.value);
          }
        }),
        h3(Select2, Object.assign({}, props, { options: options2, onValueChange: function(value) {
          props.onValueChange(value), search[1]("");
        } })),
        query && matches.length === 0 ? h3("p", { className: "dshp-note", role: "status" }, props.t.noOptions) : null
      );
    }
    function phaseBadge(plugin, t2) {
      return plugin.fiberPhase !== "failed" ? null : h3("span", { className: "dshp-badge dshp-badge-bad" }, t2.phaseFailed);
    }
    function PanelButton(props) {
      var variant = props.variant || "ghost", rest = Object.assign({}, props);
      return delete rest.variant, delete rest.size, h3("button", Object.assign({ type: "button" }, rest, { className: "dshp-btn dshp-btn-" + variant + (props.size === "md" ? "" : " dshp-btn-sm") }));
    }
    function Help(props) {
      return props.text ? h3(
        dist_exports8.Provider,
        { delayDuration: 120 },
        h3(
          dist_exports8.Root,
          null,
          h3(
            dist_exports8.Trigger,
            { asChild: !0 },
            h3(
              "button",
              { type: "button", className: "dshp-help", "aria-label": (props.label ? props.label + " \xB7 " : "") + "\u8BF4\u660E", onClick: function(event) {
                event.preventDefault();
              } },
              h3(HugeiconsIcon, { icon: HelpCircleIcon, size: 14, strokeWidth: 1.5, "aria-hidden": !0 })
            )
          ),
          h3(
            dist_exports8.Portal,
            null,
            h3(dist_exports8.Content, { className: "dshp-tooltip", side: "top", align: "start", sideOffset: 6, collisionPadding: 12 }, props.text)
          )
        )
      ) : null;
    }
    function Label3(props) {
      return h3("div", { className: "dshp-field-label" }, h3("span", null, props.label), h3(Help, { text: props.help, label: props.label }));
    }
    function PanelRow(props) {
      return h3(
        "div",
        { className: "dshp-field", "data-inline": "true" },
        h3(Label3, { label: props.label, help: props.help }),
        h3(
          "div",
          { className: "dshp-row-value" },
          props.value !== void 0 && props.value !== null ? h3("span", { className: "dshp-row-text", "data-tone": props.tone }, props.value) : null,
          props.children
        )
      );
    }
    function PanelSection(props) {
      return h3(
        "section",
        { className: "dshp-panel-section", "aria-label": props.title },
        props.title ? h3(
          "div",
          { className: "dshp-panel-section-head" },
          h3("h4", { className: "dshp-panel-section-title" }, props.title, h3(Help, { text: props.help, label: props.title })),
          props.actions || null
        ) : null,
        props.children
      );
    }
    function Range(props) {
      var unit = props.unit ? " " + props.unit : "";
      return h3(
        "div",
        { className: "dshp-range" },
        h3("input", { type: "range", "aria-label": props.label, "aria-valuetext": props.value + unit, min: props.min, max: props.max, step: props.step, value: props.value, disabled: props.disabled === !0, onChange: function(event) {
          props.onChange(Number(event.target.value));
        } }),
        h3("output", { "aria-hidden": !0 }, props.value + unit)
      );
    }
    var PANEL_UI = { Button: PanelButton, Section: PanelSection, Row: PanelRow, Help, Range };
    function FieldControl(props) {
      var field = props.field, value = props.value, labelText = props.label, change = props.onChange, invalid = props.error ? "true" : void 0;
      function settleOnEnter(event) {
        event.key === "Enter" && props.onSettle();
      }
      if (field.type === "select") {
        var options2 = (field.options || []).map(function(option) {
          return { value: option.value, label: option.label || option.value };
        }), select = h3(field.searchable === !0 ? SearchableSelect : Select2, { value, options: options2, ariaLabel: labelText, t: props.t, onValueChange: change });
        if (!field.preview) return select;
        var previewValues = Object.fromEntries(field.preview.fields.map(function(name) {
          return [name, props.draft[name]];
        }));
        return h3("div", null, select, h3(AudioPreview, { path: field.preview.path, values: previewValues, options: options2, value, fieldKey: field.key, t: props.t, onValueChange: change }));
      }
      if (field.type === "textarea")
        return h3("textarea", {
          className: "dshp-textarea",
          "aria-label": labelText,
          value,
          spellCheck: !1,
          onBlur: props.onSettle,
          rows: Number.isSafeInteger(field.rows) ? field.rows : 6,
          maxLength: Number.isSafeInteger(field.maxLength) ? field.maxLength : void 0,
          placeholder: field.placeholder || "",
          onChange: function(event) {
            change(event.target.value);
          }
        });
      if (field.type === "secret")
        return h3("input", Object.assign({}, secretFieldProps(), {
          className: "dshp-input",
          "aria-label": labelText,
          value,
          onBlur: props.onSettle,
          onKeyDown: settleOnEnter,
          placeholder: props.hasSecret ? props.t.apiKeyStored : props.t.apiKeyUnset,
          onChange: function(event) {
            change(event.target.value);
          }
        }));
      if (field.type === "boolean") return h3(Switch, { label: labelText, checked: value === !0, onToggle: function() {
        change(value !== !0);
      } });
      var unit = field.unit ? " " + field.unit : "";
      return field.type === "number" && field.control === "range" ? h3(Range, { label: labelText, unit: field.unit, min: field.min, max: field.max, step: field.step, value, onChange: function(next) {
        field.zeroOrMin && next > 0 && next < field.zeroOrMin && (next = next > value ? field.zeroOrMin : 0), change(next);
      } }) : h3("input", {
        className: "dshp-input",
        "aria-label": labelText,
        "aria-invalid": invalid,
        type: field.type === "number" ? "number" : "text",
        inputMode: field.type === "number" ? "numeric" : void 0,
        min: field.min,
        max: field.max,
        step: field.step,
        value,
        placeholder: field.placeholder || "",
        onBlur: props.onSettle,
        onKeyDown: settleOnEnter,
        onChange: function(event) {
          var next = event.target.value;
          change(field.type === "text" && field.maxLength ? [...next].slice(0, field.maxLength).join("") : next);
        }
      });
    }
    function PluginCard(props) {
      var plugin = props.plugin, t2 = props.t, busy = props.busy === !0, openState = useState23(!1), editsState = useState23({}), typingState = useState23({}), statusState = useState23({ phase: "idle", message: "", key: "" }), confirmState = useState23(!1), waitTick = useState23(0), running = useRef22(null), waiters = useRef22([]), latest = useRef22(null), status = statusState[0], edits = editsState[0], typing = typingState[0], schema = plugin.schema || {}, fields = schema.fields || [], draft = Object.assign(seedDraft(plugin), edits), visible = fields.filter(function(field) {
        return isFieldVisible(schema, field, draft);
      }), configurable = plugin.enabled && (visible.length > 0 || plugin.panel !== null && plugin.panel !== void 0), standalone = props.standalone === !0, open = configurable && (standalone || openState[0]), dirty = visible.some(function(field) {
        return isFieldEdited(plugin, field, draft);
      }), atDefaults = visible.every(function(field) {
        return field.type === "secret" || sameValue(draft[field.key], defaultFieldValue(field));
      }), errors = Object.fromEntries(visible.map(function(field) {
        return [field.key, fieldError(field, draft[field.key], t2)];
      })), invalid = visible.some(function(field) {
        return errors[field.key] && isFieldEdited(plugin, field, draft);
      }), saving = status.phase === "saving", ready = visible.filter(function(field) {
        return !typing[field.key] && !errors[field.key];
      }), patch = plugin.contextError ? {} : configPatch(plugin, ready, draft), patchKey = Object.keys(patch).length ? JSON.stringify(patch) : "", held = visible.some(function(field) {
        return field.type === "secret" && typing[field.key] && isFieldEdited(plugin, field, draft);
      }), typingKey = JSON.stringify(typing);
      latest.current = { plugin, flush: plugin.contextError ? {} : configPatch(plugin, visible.filter(function(field) {
        return !errors[field.key];
      }), draft) }, useEffect24(function() {
        if (status.phase === "saved") {
          var timer = setTimeout(function() {
            statusState[1]({ phase: "idle", message: "", key: "" });
          }, 2400);
          return function() {
            clearTimeout(timer);
          };
        }
      }, [status]), useEffect24(function() {
        var keys = Object.keys(typing).filter(function(key) {
          return !fields.some(function(field) {
            return field.key === key && field.type === "secret";
          });
        });
        if (keys.length) {
          var timer = setTimeout(function() {
            settle(keys);
          }, TYPING_IDLE_MS);
          return function() {
            clearTimeout(timer);
          };
        }
      }, [JSON.stringify(edits), typingKey]), useEffect24(function() {
        if (confirmState[0]) {
          var timer = setTimeout(function() {
            confirmState[1](!1);
          }, 4e3);
          return function() {
            clearTimeout(timer);
          };
        }
      }, [confirmState[0]]), useEffect24(function() {
        if (!running.current) {
          if (patchKey && !(status.phase === "error" && status.key === patchKey)) {
            commit();
            return;
          }
          if (!(!waiters.current.length || typingKey !== "{}")) {
            var pending = waiters.current;
            waiters.current = [];
            var failure = status.phase === "error" ? status.message : invalid ? t2.invalidFields : "";
            pending.forEach(function(waiter) {
              failure ? waiter.reject(new Error(failure)) : waiter.resolve();
            });
          }
        }
      }, [patchKey, status, typingKey, waitTick[0]]), useEffect24(function() {
        return function() {
          var last = latest.current;
          Object.keys(last.flush).length && props.onSave(last.plugin.id, last.flush).catch(function(error) {
            console.error("[dsh-hub] settings were not saved on close", error);
          });
        };
      }, []);
      function commit() {
        var sent = patch, key = patchKey, values = Object.fromEntries(Object.keys(sent).map(function(name) {
          return [name, draft[name]];
        }));
        statusState[1]({ phase: "saving", message: "", key }), running.current = props.onSave(plugin.id, sent).then(
          function(body2) {
            return running.current = null, editsState[1](function(current) {
              var next = Object.assign({}, current);
              return Object.keys(values).forEach(function(name) {
                next[name] === values[name] && delete next[name];
              }), next;
            }), statusState[1]({ phase: "saved", message: "", key: "" }), body2;
          },
          function(error) {
            throw running.current = null, statusState[1]({ phase: "error", message: String(error && error.message ? error.message : error), key }), error;
          }
        ), running.current.catch(function() {
        });
      }
      function settle(keys) {
        typingState[1](function(current) {
          var next = Object.assign({}, current);
          return (keys || Object.keys(next)).forEach(function(name) {
            delete next[name];
          }), next;
        });
      }
      function setField(key, value, typed) {
        editsState[1](function(current) {
          return Object.assign({}, current, { [key]: value });
        }), typingState[1](function(current) {
          var next = Object.assign({}, current);
          return typed ? next[key] = !0 : delete next[key], next;
        });
      }
      function reset() {
        editsState[1]({}), typingState[1]({}), statusState[1]({ phase: "idle", message: "", key: "" });
      }
      function save() {
        return new Promise(function(resolve, reject) {
          waiters.current.push({ resolve, reject }), settle(), waitTick[1](function(tick) {
            return tick + 1;
          });
        });
      }
      function retry() {
        statusState[1]({ phase: "idle", message: "", key: "" });
      }
      function restoreDefaults() {
        if (!confirmState[0]) {
          confirmState[1](!0);
          return;
        }
        confirmState[1](!1);
        var defaults = defaultsDraft(fields, draft);
        editsState[1](function(current) {
          return Object.assign({}, current, Object.fromEntries(fields.filter(function(field) {
            return field.type !== "secret";
          }).map(function(field) {
            return [field.key, defaults[field.key]];
          })));
        }), typingState[1]({});
      }
      function fieldRow(field) {
        var key = field.key, labelText = field.label || t2.field, isInline = field.type === "boolean" || field.type === "number" || field.type === "text" || field.type === "secret" || field.type === "select" && !field.searchable && !field.preview, typed = field.type === "textarea" || field.type === "secret" || field.type === "text" || field.type === "number" && field.control !== "range", labelNode = h3(Label3, { label: labelText, help: field.description });
        return field.contextRule && (labelNode = h3(
          "div",
          { className: "dshp-field-head" },
          labelNode,
          h3(PanelButton, { variant: "quiet", size: "sm", disabled: sameValue(draft[key], defaultFieldValue(field)), onClick: function() {
            setField(key, defaultFieldValue(field));
          } }, t2.restoreFieldDefault)
        )), h3(
          "div",
          { key, className: "dshp-field", "data-inline": isInline ? "true" : void 0 },
          labelNode,
          h3(FieldControl, {
            field,
            value: draft[key],
            draft,
            label: labelText,
            t: t2,
            error: errors[key],
            hasSecret: plugin.hasSecrets?.[key] === !0 || key === "apiKey" && plugin.hasKey === !0,
            onChange: function(value) {
              setField(key, value, typed);
            },
            onSettle: function() {
              settle([key]);
            }
          }),
          errors[key] ? h3("div", { className: "dshp-field-error", role: "alert" }, errors[key]) : null
        );
      }
      var body = null;
      if (open) {
        var panelGroup = plugin.panel && plugin.panel.group ? plugin.panel.group : null, panel = plugin.panel ? props.renderSlot(props.panelSlot, { plugin, draft, dirty, save, setField, ui: PANEL_UI }, { entryKey: plugin.id, fallback: null }) : null, rows = visible.filter(function(field) {
          return field.control !== "panel";
        }), groups = [];
        rows.forEach(function(field) {
          field.group && !groups.includes(field.group) && groups.push(field.group);
        }), panelGroup && !groups.includes(panelGroup) && groups.push(panelGroup), body = h3(
          "div",
          { className: "dshp-card-body" },
          plugin.contextError ? h3("p", { className: "dshp-alert", role: "alert" }, plugin.contextError) : null,
          rows.filter(function(field) {
            return !field.group;
          }).map(fieldRow),
          groups.map(function(group) {
            return h3(
              "details",
              { key: group, className: "dshp-config-group" },
              h3("summary", null, group),
              rows.filter(function(field) {
                return field.group === group;
              }).map(fieldRow),
              group === panelGroup ? panel : null
            );
          }),
          panelGroup ? null : panel,
          plugin.contextRpc ? h3(ContextPanel, { plugin, Select: Select2, rpc: props.rpc }) : null
        );
      }
      var displayName = props.title || PLUGIN_TITLES[plugin.id] || plugin.name, collapsible = configurable && !standalone, toggleOpen = function() {
        openState[1](!open);
      }, hasForm = configurable && visible.length > 0, unsaved = dirty && !saving && (invalid || held || status.phase === "error"), lead = h3(
        "div",
        {
          className: "dshp-card-lead",
          "data-clickable": collapsible ? "true" : void 0,
          onClick: collapsible ? function(event) {
            event.target.closest("button") || toggleOpen();
          } : void 0
        },
        h3(
          "div",
          { className: "dshp-row-main" },
          h3("span", { className: "dshp-row-name" }, displayName),
          phaseBadge(plugin, t2),
          unsaved ? h3("span", { className: "dshp-unsaved" }, t2.unsaved) : null,
          h3("span", { className: "dshp-card-status", role: "status" }, saving ? t2.saving : status.phase === "saved" ? t2.saved : "")
        ),
        props.hint ? h3("span", { className: "dshp-card-hint" }, props.hint) : null
      ), trail = h3(
        "div",
        { className: "dshp-card-trail" },
        hasForm && open ? h3(PanelButton, { variant: confirmState[0] ? "primary" : "ghost", disabled: atDefaults && !confirmState[0], onClick: restoreDefaults }, confirmState[0] ? t2.confirmRestoreDefaults : t2.restoreDefaults) : null,
        standalone ? null : configurable ? h3(
          "button",
          { type: "button", "aria-expanded": open, "aria-label": displayName + "\uFF1A" + (open ? t2.close : t2.open), className: "dshp-card-toggle", onClick: toggleOpen },
          h3(HugeiconsIcon, { icon: ArrowDown01Icon, size: 16, className: "dshp-chevron", strokeWidth: 1.5, "aria-hidden": !0 })
        ) : h3("span", { className: "dshp-card-toggle", "aria-hidden": !0 }),
        h3(Switch, {
          checked: plugin.enabled,
          disabled: busy,
          label: displayName + "\uFF1A" + (plugin.enabled ? t2.toggleDisable : t2.toggleEnable),
          onToggle: function() {
            props.onToggle(plugin.id, !plugin.enabled).then(function() {
              plugin.enabled && (openState[1](!1), reset());
            }, function() {
            });
          }
        })
      );
      return h3(
        "div",
        { id: "dshp-plugin-" + plugin.id, className: "dshp-card", "data-open": open },
        h3("div", { className: "dshp-card-header" }, lead, trail),
        status.phase === "error" ? h3(
          "div",
          { className: "dshp-alert dshp-card-alert", role: "alert" },
          h3("span", null, status.message),
          status.key ? h3(PanelButton, { variant: "ghost", onClick: retry }, t2.retry) : null
        ) : null,
        body
      );
    }
    function usePluginHub() {
      var summaryState = useState23(null), errorState = useState23(""), loadErrorState = useState23(""), busyState = useState23(!1), summary = summaryState[0], requests = react.useRef({ generation: 0, busy: !1 });
      useEffect24(function() {
        var alive = !0, loading = !1;
        function reconcile() {
          if (!(loading || requests.current.busy || document.visibilityState === "hidden")) {
            loading = !0;
            var generation = requests.current.generation;
            loadSummary().then(function(body) {
              alive && generation === requests.current.generation && (summaryState[1](body), loadErrorState[1](""));
            }, function(err) {
              alive && generation === requests.current.generation && loadErrorState[1](String(err.message || err));
            }).finally(function() {
              loading = !1;
            });
          }
        }
        reconcile();
        var timer = setInterval(reconcile, 3e3);
        return window.addEventListener("focus", reconcile), document.addEventListener("visibilitychange", reconcile), function() {
          alive = !1, clearInterval(timer), window.removeEventListener("focus", reconcile), document.removeEventListener("visibilitychange", reconcile);
        };
      }, []);
      var toggle = function(id, enabled) {
        if (requests.current.busy) return Promise.reject(new Error("\u64CD\u4F5C\u8FDB\u884C\u4E2D"));
        var plugin = (summary.plugins || []).find(function(row) {
          return row.id === id;
        });
        return requests.current.busy = !0, requests.current.generation += 1, busyState[1](!0), errorState[1](""), setPluginEnabled(plugin.package, enabled).then(function(result) {
          return loadSummary().then(function(body) {
            return result.refresh && window.location.reload(), body;
          });
        }).then(
          function(body) {
            return requests.current.busy = !1, busyState[1](!1), summaryState[1](body), body;
          },
          function(err) {
            throw requests.current.busy = !1, busyState[1](!1), errorState[1](String(err && err.message ? err.message : err)), err;
          }
        );
      }, saves = react.useRef(Promise.resolve()), save = function(id, config) {
        var run = saves.current.then(function() {
          var plugin = (summary.plugins || []).find(function(row) {
            return row.id === id;
          }), path = plugin?.schema?.validationPath, validation = path ? Promise.resolve().then(async function() {
            if (!/^\/(?!\/)[\w/-]+$/.test(path)) throw new Error("Invalid configuration validation path");
            var response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(config), signal: AbortSignal.timeout(1e4) }), result = await response.json();
            if (!response.ok || !result.ok) throw new Error(result.error || "\u914D\u7F6E\u6821\u9A8C\u5931\u8D25");
          }) : Promise.resolve();
          return validation.then(function() {
            return postAction({ action: "save-config", plugin: id, config });
          }).then(function(body) {
            return requests.current.generation += 1, summaryState[1](body), body;
          });
        });
        return saves.current = run.catch(function() {
        }), run;
      }, rpc = async function(channel, endpoint, payload) {
        if (!/^\/dsh-[a-z-]+$/.test(channel)) throw Error("\u4E0A\u4E0B\u6587\u901A\u9053\u65E0\u6548");
        var result = await scope.connection.rpc.call(channel, endpoint, payload, AbortSignal.timeout(15e3));
        if (!result.ok) throw Error(result.error?.message || "\u4E0A\u4E0B\u6587\u8BFB\u53D6\u5931\u8D25");
        return result.value;
      };
      return {
        plugins: summary ? summary.plugins || [] : null,
        error: errorState[0] || loadErrorState[0],
        busy: busyState[0],
        toggle,
        save,
        rpc
      };
    }
    function hubCard(hub, plugin, props) {
      return h3(PluginCard, Object.assign({
        key: plugin.id,
        plugin,
        t: labels(),
        busy: hub.busy,
        onToggle: hub.toggle,
        onSave: hub.save,
        rpc: hub.rpc
      }, props));
    }
    function hubAlert(hub) {
      return hub.error !== "" ? h3("p", { className: "dshp-alert", role: "alert" }, hub.error) : null;
    }
    function PluginsTab(props) {
      var hub = usePluginHub(), placed = hub.plugins === null ? null : hub.plugins.filter(function(plugin) {
        return plugin.placement === "plugins";
      }), body;
      return placed === null ? body = h3("p", { className: "dshp-note" }, t("loading")) : placed.length === 0 ? body = h3("p", { className: "dshp-empty" }, t("empty")) : body = PLUGIN_GROUPS.map(function([id, label, belongs]) {
        var rows = placed.filter(belongs);
        return rows.length ? h3(
          "section",
          { key: id, className: "dshp-layer", "aria-label": label },
          h3("h3", { className: "dshp-layer-heading" }, label),
          rows.map(function(plugin) {
            return hubCard(hub, plugin, { renderSlot: props.renderSlot, panelSlot: panelSlotFor("plugins") });
          })
        ) : null;
      }), h3("div", { className: "dshp-section" }, hubAlert(hub), h3("div", { className: "dshp-panel" }, body));
    }
    function placedCards(hub, placement, props) {
      if (hub.plugins === null) return h3("p", { className: "dshp-note" }, t("loading"));
      var rows = hub.plugins.filter(function(plugin) {
        return plugin.placement === placement;
      });
      return rows.length ? rows.map(function(plugin) {
        return hubCard(hub, plugin, Object.assign({ standalone: !0, renderSlot: props.renderSlot, panelSlot: panelSlotFor(placement) }, props.card));
      }) : h3("p", { className: "dshp-empty" }, t("notInstalled"));
    }
    function PlacedBlock(props) {
      var hub = usePluginHub();
      return h3(
        "div",
        { className: "dshp-section" },
        props.heading ? h3("h2", { className: "dshp-heading" }, props.heading) : null,
        hubAlert(hub),
        placedCards(hub, props.placement, props)
      );
    }
    function VoiceSection() {
      return h3(
        "div",
        { className: "dshp-section" },
        h3("h2", { className: "dshp-heading" }, t("voice")),
        h3(
          "div",
          { className: "dshp-pref-row", "aria-disabled": "true" },
          h3(
            "div",
            null,
            h3("div", { className: "dshp-pref-title" }, t("voiceSwitch"), h3("span", { className: "dshp-badge" }, t("notReady"))),
            h3("div", { className: "dshp-pref-hint" }, t("voiceNotReadyHint"))
          ),
          h3(import_dsh_client_ui_primitives.Switch, { checked: !1, disabled: !0, label: t("voiceSwitch"), onChange: function() {
          } })
        )
      );
    }
    function AppearanceBlock(props) {
      return h3(
        "div",
        { className: "dshp-appearance" },
        h3(PlacedBlock, { placement: "appearance", renderSlot: props.renderSlot, card: { hint: t("themeHint") } })
      );
    }
    function PersonalizationBlock(props) {
      return h3(PlacedBlock, { placement: "personalization", heading: PLUGIN_TITLES.assistant, renderSlot: props.renderSlot, card: { title: t("assistantRules") } });
    }
    function NotificationsRow() {
      return h3(
        "div",
        { className: "dshp-pref-row", "aria-disabled": "true" },
        h3(
          "div",
          null,
          h3("div", { className: "dshp-pref-title" }, t("notifications"), h3("span", { className: "dshp-badge" }, t("notReady"))),
          h3("div", { className: "dshp-pref-hint" }, t("notificationsHint"))
        ),
        h3(import_dsh_client_ui_primitives.Switch, { checked: !1, disabled: !0, label: t("notifications"), onChange: function() {
        } })
      );
    }
    function sectionIcon(icon) {
      return function(props) {
        return h3(HugeiconsIcon, { icon, size: props.size, strokeWidth: 1.5, "aria-hidden": !0 });
      };
    }
    scope.slots.inject("settings.plugins.tab", function* () {
      yield scope.slots.register(
        { name: "settings.plugins.tab", id: "vora", order: 0, label: () => t("tab"), locale: NS, children: { "dsh-plugins.panel": { kind: "keyed", scope: "root" } } },
        PluginsTab
      );
    }), scope.slots.inject("settings.section", function* () {
      yield scope.slots.register(
        { name: "settings.section", id: "voice", order: 12, label: () => t("voice"), locale: NS, children: { "dsh-plugins.panel.voice": { kind: "keyed", scope: "root" } } },
        VoiceSection
      );
    }), scope.slots.inject("settings.appearance.item", function* () {
      yield scope.slots.register(
        { name: "settings.appearance.item", id: "vora-theme", order: 20, children: { "dsh-plugins.panel.appearance": { kind: "keyed", scope: "root" } } },
        AppearanceBlock
      );
    }), scope.slots.inject("settings.personalization.item", function* () {
      yield scope.slots.register(
        { name: "settings.personalization.item", id: "assistant", order: 10, children: { "dsh-plugins.panel.personalization": { kind: "keyed", scope: "root" } } },
        PersonalizationBlock
      );
    }), scope.slots.inject("settings.general.item", function* () {
      yield scope.slots.register({ name: "settings.general.item", id: "notifications", order: 40 }, NotificationsRow);
    }), scope.slots.inject("settings.section", function* () {
      yield scope.slots.register(
        { name: "settings.section", id: "vora-updates", order: 100, label: () => t("updates"), locale: NS, children: { "settings.updates.item": { kind: "list", scope: "root" } } },
        UpdatesSection
      );
    }), scope.slots.inject("settings.section.icon", function* () {
      for (var id of Object.keys(SECTION_ICONS))
        yield scope.slots.register({ name: "settings.section.icon", id }, sectionIcon(SECTION_ICONS[id]));
    }), scope.slots.inject("shell.overlay", function* () {
      yield scope.slots.register({ name: "shell.overlay", id: "dsh-hub-whatsnew", order: 100, label: t("updates") }, WhatsNew), yield scope.slots.register({ name: "shell.overlay", id: "dsh-hub-update-notice", order: 101, label: t("updates") }, UpdateNotice);
    });
  });
}
var inject = [];

    })(module, exports, require)
    return module.exports
  },
})
