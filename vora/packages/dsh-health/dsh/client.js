// Generated from packages/dsh-health/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-health",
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

// packages/dsh-health/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  calendarRange: () => calendarRange,
  inject: () => inject,
  lunarLabel: () => lunarLabel,
  trainingMetric: () => trainingMetric
});
module.exports = __toCommonJS(client_source_exports);
var React67 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
var React4 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-primitive/dist/index.mjs
var React3 = __toESM(require("react"), 1), ReactDOM = __toESM(require("react-dom"), 1);

// node_modules/@radix-ui/react-slot/dist/index.mjs
var React2 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-compose-refs/dist/index.mjs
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

// node_modules/@radix-ui/react-slot/dist/index.mjs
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

// node_modules/@radix-ui/react-primitive/dist/index.mjs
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
  let Slot3 = createSlot("Primitive.".concat(node)), Node2 = React3.forwardRef((props, forwardedRef) => {
    let { asChild, ...primitiveProps } = props, Comp = asChild ? Slot3 : node;
    return typeof window < "u" && (window[/* @__PURE__ */ Symbol.for("radix-ui")] = !0), /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Comp, { ...primitiveProps, ref: forwardedRef });
  });
  return Node2.displayName = "Primitive.".concat(node), { ...primitive, [node]: Node2 };
}, {});
function dispatchDiscreteCustomEvent(target, event) {
  target && ReactDOM.flushSync(() => target.dispatchEvent(event));
}
__name3(dispatchDiscreteCustomEvent, "dispatchDiscreteCustomEvent");

// node_modules/@radix-ui/react-visually-hidden/dist/index.mjs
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

// node_modules/@radix-ui/react-context/dist/index.mjs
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

// node_modules/@radix-ui/react-collection/dist/index.mjs
var React6 = __toESM(require("react"), 1);
var import_jsx_runtime4 = require("react/jsx-runtime"), React22 = __toESM(require("react"), 1);
var import_jsx_runtime5 = require("react/jsx-runtime"), __defProp7 = Object.defineProperty, __name6 = (target, value) => __defProp7(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createCollection(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope2] = createContextScope(PROVIDER_NAME2), [CollectionProviderImpl, useCollectionContext] = createCollectionContext(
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
  function useCollection2(scope) {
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
  return __name6(useCollection2, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection2,
    createCollectionScope2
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
function at(array2, index2) {
  if ("at" in Array.prototype)
    return Array.prototype.at.call(array2, index2);
  let actualIndex = toSafeIndex(array2, index2);
  return actualIndex === -1 ? void 0 : array2[actualIndex];
}
__name6(at, "at");
function toSafeIndex(array2, index2) {
  let length = array2.length, relativeIndex = toSafeInteger(index2), actualIndex = relativeIndex >= 0 ? relativeIndex : length + relativeIndex;
  return actualIndex < 0 || actualIndex >= length ? -1 : actualIndex;
}
__name6(toSafeIndex, "toSafeIndex");
function toSafeInteger(number) {
  return number !== number || number === 0 ? 0 : Math.trunc(number);
}
__name6(toSafeInteger, "toSafeInteger");
// @__NO_SIDE_EFFECTS__
function createCollection2(name) {
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope2] = createContextScope(PROVIDER_NAME2), [CollectionContextProvider, useCollectionContext] = createCollectionContext(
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
  function useCollection2(scope) {
    let { itemMap } = useCollectionContext(name + "CollectionConsumer", scope);
    return itemMap;
  }
  return __name6(useCollection2, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    {
      createCollectionScope: createCollectionScope2,
      useCollection: useCollection2,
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

// node_modules/@radix-ui/primitive/dist/index.mjs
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

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React9 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React7 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React7.useLayoutEffect : () => {
};

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React23 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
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

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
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

// node_modules/@radix-ui/react-presence/dist/index.mjs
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

// node_modules/@radix-ui/react-id/dist/index.mjs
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

// node_modules/@radix-ui/react-direction/dist/index.mjs
var React12 = __toESM(require("react"), 1), import_jsx_runtime6 = require("react/jsx-runtime"), __defProp13 = Object.defineProperty, __name12 = (target, value) => __defProp13(target, "name", { value, configurable: !0 }), DirectionContext = React12.createContext(void 0);
function useDirection(localDir) {
  let globalDir = React12.useContext(DirectionContext);
  return localDir || globalDir || "ltr";
}
__name12(useDirection, "useDirection");

// node_modules/@radix-ui/react-dialog/dist/index.mjs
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

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React14 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React13 = __toESM(require("react"), 1), __defProp14 = Object.defineProperty, __name13 = (target, value) => __defProp14(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React13.useRef(callback);
  return React13.useEffect(() => {
    callbackRef.current = callback;
  }), React13.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name13(useCallbackRef, "useCallbackRef");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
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

// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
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
function arrayRemove(array2, item) {
  let updatedArray = [...array2], index2 = updatedArray.indexOf(item);
  return index2 !== -1 && updatedArray.splice(index2, 1), updatedArray;
}
__name15(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name15(removeLinks, "removeLinks");

// node_modules/@radix-ui/react-portal/dist/index.mjs
var React16 = __toESM(require("react"), 1), ReactDOM2 = __toESM(require("react-dom"), 1);
var import_jsx_runtime9 = require("react/jsx-runtime"), __defProp17 = Object.defineProperty, __name16 = (target, value) => __defProp17(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React16.forwardRef(
  /* @__PURE__ */ __name16(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React16.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM2.createPortal(/* @__PURE__ */ (0, import_jsx_runtime9.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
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

// node_modules/tslib/tslib.es6.mjs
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

// node_modules/react-remove-scroll/dist/es2015/Combination.js
var React27 = __toESM(require("react"));

// node_modules/react-remove-scroll/dist/es2015/UI.js
var React20 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/constants.js
var zeroRightClassName = "right-scroll-bar-position", fullWidthClassName = "width-before-scroll-bar", noScrollbarsClassName = "with-scroll-bars-hidden", removedBarSizeVariable = "--removed-body-scroll-bar-size";

// node_modules/use-callback-ref/dist/es2015/assignRef.js
function assignRef(ref, value) {
  return typeof ref == "function" ? ref(value) : ref && (ref.current = value), ref;
}

// node_modules/use-callback-ref/dist/es2015/useRef.js
var import_react = require("react");
function useCallbackRef2(initialValue, callback) {
  var ref = (0, import_react.useState)(function() {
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

// node_modules/use-callback-ref/dist/es2015/useMergeRef.js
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

// node_modules/use-sidecar/dist/es2015/medium.js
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

// node_modules/use-sidecar/dist/es2015/exports.js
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

// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// node_modules/react-remove-scroll/dist/es2015/UI.js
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

// node_modules/react-remove-scroll/dist/es2015/SideEffect.js
var React26 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React25 = __toESM(require("react"));

// node_modules/react-style-singleton/dist/es2015/hook.js
var React21 = __toESM(require("react"));

// node_modules/get-nonce/dist/es2015/index.js
var currentNonce;
var getNonce = function() {
  if (currentNonce)
    return currentNonce;
  if (typeof __webpack_nonce__ < "u")
    return __webpack_nonce__;
};

// node_modules/react-style-singleton/dist/es2015/singleton.js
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

// node_modules/react-style-singleton/dist/es2015/hook.js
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

// node_modules/react-style-singleton/dist/es2015/component.js
var styleSingleton = function() {
  var useStyle = styleHookSingleton(), Sheet = function(_a) {
    var styles = _a.styles, dynamic = _a.dynamic;
    return useStyle(styles, dynamic), null;
  };
  return Sheet;
};

// node_modules/react-remove-scroll-bar/dist/es2015/utils.js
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

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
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

// node_modules/react-remove-scroll/dist/es2015/aggresiveCapture.js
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

// node_modules/react-remove-scroll/dist/es2015/handleScroll.js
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

// node_modules/react-remove-scroll/dist/es2015/SideEffect.js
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

// node_modules/react-remove-scroll/dist/es2015/sidecar.js
var sidecar_default = exportSidecar(effectCar, RemoveScrollSideCar);

// node_modules/react-remove-scroll/dist/es2015/Combination.js
var ReactRemoveScroll = React27.forwardRef(function(props, ref) {
  return React27.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
});
ReactRemoveScroll.classNames = RemoveScroll.classNames;
var Combination_default = ReactRemoveScroll;

// node_modules/aria-hidden/dist/es2015/index.js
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

// node_modules/@radix-ui/react-dialog/dist/index.mjs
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

// node_modules/@radix-ui/react-use-size/dist/index.mjs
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

// node_modules/@radix-ui/react-popper/dist/index.mjs
var React32 = __toESM(require("react"), 1);

// node_modules/@floating-ui/utils/dist/floating-ui.utils.mjs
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
  let alignment = getAlignment(placement), list3 = getSideList(getSide(placement), direction === "start", rtl);
  return alignment && (list3 = list3.map((side) => side + "-" + alignment), flipAlignment && (list3 = list3.concat(list3.map(getOppositeAlignmentPlacement)))), list3;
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

// node_modules/@floating-ui/core/dist/floating-ui.core.mjs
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
    let centerToReference = endDiff / 2 - startDiff / 2, largestPossiblePadding = clientSize / 2 - arrowDimensions[length] / 2 - 1, minPadding = min(paddingObject[minProp], largestPossiblePadding), maxPadding = min(paddingObject[maxProp], largestPossiblePadding), max3 = clientSize - arrowDimensions[length] - maxPadding, center = clientSize / 2 - arrowDimensions[length] / 2 + centerToReference, offset4 = clamp(minPadding, center, max3), shouldAddOffset = !middlewareData.arrow && getAlignment(placement) != null && center !== offset4 && rects.reference[length] / 2 - (center < minPadding ? minPadding : maxPadding) - arrowDimensions[length] / 2 < 0, alignmentOffset = shouldAddOffset ? center < minPadding ? center - minPadding : center - max3 : 0;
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

// node_modules/@floating-ui/utils/dist/floating-ui.utils.dom.mjs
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
function getOverflowAncestors(node, list3, traverseIframes) {
  var _node$ownerDocument2;
  list3 === void 0 && (list3 = []), traverseIframes === void 0 && (traverseIframes = !0);
  let scrollableAncestor = getNearestOverflowAncestor(node), isBody = scrollableAncestor === ((_node$ownerDocument2 = node.ownerDocument) == null ? void 0 : _node$ownerDocument2.body), win = getWindow(scrollableAncestor);
  if (isBody) {
    let frameElement = getFrameElement(win);
    return list3.concat(win, win.visualViewport || [], isOverflowElement(scrollableAncestor) ? scrollableAncestor : [], frameElement && traverseIframes ? getOverflowAncestors(frameElement) : []);
  } else
    return list3.concat(scrollableAncestor, getOverflowAncestors(scrollableAncestor, [], traverseIframes));
}
function getFrameElement(win) {
  return win.parent && Object.getPrototypeOf(win.parent) ? win.frameElement : null;
}

// node_modules/@floating-ui/dom/dist/floating-ui.dom.mjs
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

// node_modules/@floating-ui/react-dom/dist/floating-ui.react-dom.mjs
var React30 = __toESM(require("react"), 1), import_react2 = require("react"), ReactDOM3 = __toESM(require("react-dom"), 1), isClient = typeof document < "u", noop = function() {
}, index = isClient ? import_react2.useLayoutEffect : noop;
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

// node_modules/@radix-ui/react-arrow/dist/index.mjs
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

// node_modules/@radix-ui/react-popper/dist/index.mjs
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

// node_modules/@radix-ui/react-use-previous/dist/index.mjs
var React33 = __toESM(require("react"), 1), __defProp23 = Object.defineProperty, __name22 = (target, value) => __defProp23(target, "name", { value, configurable: !0 });
function usePrevious(value) {
  let ref = React33.useRef({ value, previous: value });
  return React33.useMemo(() => (ref.current.value !== value && (ref.current.previous = ref.current.value, ref.current.value = value), ref.current.previous), [value]);
}
__name22(usePrevious, "usePrevious");

// node_modules/@radix-ui/number/dist/index.mjs
var __defProp24 = Object.defineProperty, __name23 = (target, value) => __defProp24(target, "name", { value, configurable: !0 });
function clamp2(value, [min3, max3]) {
  return Math.min(max3, Math.max(min3, value));
}
__name23(clamp2, "clamp");

// node_modules/@radix-ui/react-select/dist/index.mjs
var dist_exports3 = {};
__export(dist_exports3, {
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
var React34 = __toESM(require("react"), 1), ReactDOM4 = __toESM(require("react-dom"), 1);
var import_jsx_runtime13 = require("react/jsx-runtime"), __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 }), OPEN_KEYS = [" ", "Enter", "ArrowUp", "ArrowDown"], SELECTION_KEYS = [" ", "Enter"], SELECT_NAME = "Select", [Collection, useCollection, createCollectionScope] = createCollection(SELECT_NAME), [createSelectContext, createSelectScope] = createContextScope(SELECT_NAME, [
  createCollectionScope,
  createPopperScope
]), usePopperScope = createPopperScope(), [SelectProviderImpl, useSelectContext] = createSelectContext(SELECT_NAME), [SelectNativeOptionsProvider, useSelectNativeOptionsContext] = createSelectContext(SELECT_NAME);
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
  } = props, popperScope = usePopperScope(__scopeSelect), [trigger, setTrigger] = React34.useState(null), [valueNode, setValueNode] = React34.useState(null), [valueNodeHasChildren, setValueNodeHasChildren] = React34.useState(!1), direction = useDirection(dir), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: SELECT_NAME
  }), [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue,
    onChange: onValueChange,
    caller: SELECT_NAME
  }), triggerPointerDownPosRef = React34.useRef(null), initialValueRef = React34.useRef(value);
  React34.useEffect(() => {
    let associatedForm = form ? trigger?.ownerDocument.getElementById(form) : trigger?.form;
    if (associatedForm instanceof HTMLFormElement) {
      let reset = /* @__PURE__ */ __name24(() => setValue(initialValueRef.current), "reset");
      return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
    }
  }, [form, trigger, setValue]);
  let isFormControl = trigger ? !!form || !!trigger.closest("form") : !0, [nativeOptionsSet, setNativeOptionsSet] = React34.useState(/* @__PURE__ */ new Set()), contentId = useId(), nativeSelectKey = Array.from(nativeOptionsSet).map((option) => option.props.value).join(";"), handleNativeOptionAdd = React34.useCallback((option) => {
    setNativeOptionsSet((prev) => new Set(prev).add(option));
  }, []), handleNativeOptionRemove = React34.useCallback((option) => {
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
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(SelectProviderImpl, { scope: __scopeSelect, ...context, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Provider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    SelectNativeOptionsProvider,
    {
      scope: __scopeSelect,
      onNativeOptionAdd: handleNativeOptionAdd,
      onNativeOptionRemove: handleNativeOptionRemove,
      children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(context) : children
    }
  ) }) }) });
}
__name24(SelectProvider, "SelectProvider");
var Select = /* @__PURE__ */ __name24((props) => {
  let { __scopeSelect, children, ...providerProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    SelectProvider,
    {
      __scopeSelect,
      ...providerProps,
      internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
        children,
        isFormControl ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          SelectBubbleInput,
          {
            __scopeSelect
          }
        ) : null
      ] })
    }
  );
}, "Select"), TRIGGER_NAME2 = "SelectTrigger", SelectTrigger = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, disabled = !1, ...triggerProps } = props, popperScope = usePopperScope(__scopeSelect), context = useSelectContext(TRIGGER_NAME2, __scopeSelect), isDisabled = context.disabled || disabled, composedRefs = useComposedRefs(forwardedRef, context.onTriggerChange), getItems = useCollection(__scopeSelect), pointerTypeRef = React34.useRef("touch"), [searchRef, handleTypeaheadSearch, resetTypeahead] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.value === context.value), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem !== void 0 && context.onValueChange(nextItem.value);
    }), handleOpen = /* @__PURE__ */ __name24((pointerEvent) => {
      isDisabled || (context.onOpenChange(!0), resetTypeahead()), pointerEvent && (context.triggerPointerDownPosRef.current = {
        x: Math.round(pointerEvent.pageX),
        y: Math.round(pointerEvent.pageY)
      });
    }, "handleOpen");
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), VALUE_NAME = "SelectValue", SelectValue = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, className, style, children, placeholder = "", ...valueProps } = props, context = useSelectContext(VALUE_NAME, __scopeSelect), { onValueNodeHasChildrenChange } = context, hasChildren = children !== void 0, composedRefs = useComposedRefs(forwardedRef, context.onValueNodeChange);
    useLayoutEffect2(() => {
      onValueNodeHasChildrenChange(hasChildren);
    }, [onValueNodeHasChildrenChange, hasChildren]);
    let showPlaceholder = shouldShowPlaceholder(context.value);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Primitive.span,
      {
        ...valueProps,
        asChild: showPlaceholder ? !1 : valueProps.asChild,
        ref: composedRefs,
        style: { pointerEvents: "none" },
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(React34.Fragment, { children: showPlaceholder ? placeholder : children }, showPlaceholder ? "placeholder" : "value")
      }
    );
  }, "SelectValue")
), SelectIcon = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, children, ...iconProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.span, { "aria-hidden": !0, ...iconProps, ref: forwardedRef, children: children || "\u25BC" });
  }, "SelectIcon")
), PORTAL_NAME2 = "SelectPortal", [PortalProvider2, usePortalContext2] = createSelectContext(PORTAL_NAME2, {
  forceMount: void 0
}), SelectPortal = /* @__PURE__ */ __name24((props) => {
  let { __scopeSelect, forceMount, ...portalProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PortalProvider2, { scope: props.__scopeSelect, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Portal, { asChild: !0, ...portalProps }) });
}, "SelectPortal"), CONTENT_NAME3 = "SelectContent", SelectContent = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeSelect), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useSelectContext(CONTENT_NAME3, props.__scopeSelect), [fragment, setFragment] = React34.useState();
    return useLayoutEffect2(() => {
      setFragment(new DocumentFragment());
    }, []), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Presence, { present: forceMount || context.open, children: ({ present }) => present ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(SelectContentImpl, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(SelectContentFragment, { ...contentProps, fragment }) });
  }, "SelectContent")
), SelectContentFragment = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeSelect, children, fragment } = props;
  return fragment ? ReactDOM4.createPortal(
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(SelectContentProvider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { ref: forwardedRef, children }) }) }),
    fragment
  ) : null;
}, "SelectContentFragment")), CONTENT_MARGIN = 10, [SelectContentProvider, useSelectContentContext] = createSelectContext(CONTENT_NAME3), Slot2 = createSlot("SelectContent.RemoveScroll"), SelectContentImpl = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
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
    } = props, context = useSelectContext(CONTENT_NAME3, __scopeSelect), [content, setContent] = React34.useState(null), [viewport, setViewport] = React34.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [selectedItem, setSelectedItem] = React34.useState(null), [selectedItemText, setSelectedItemText] = React34.useState(
      null
    ), getItems = useCollection(__scopeSelect), [isPositioned, setIsPositioned] = React34.useState(!1), firstValidItemFoundRef = React34.useRef(!1);
    React34.useEffect(() => {
      if (content) return hideOthers(content);
    }, [content]), useFocusGuards();
    let focusFirst2 = React34.useCallback(
      (candidates) => {
        let [firstItem, ...restItems] = getItems().map((item) => item.ref.current), [lastItem] = restItems.slice(-1), PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
        for (let candidate of candidates)
          if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate?.scrollIntoView({ block: "nearest" }), candidate === firstItem && viewport && (viewport.scrollTop = 0), candidate === lastItem && viewport && (viewport.scrollTop = viewport.scrollHeight), candidate?.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
      },
      [getItems, viewport]
    ), focusSelectedItem = React34.useCallback(
      () => focusFirst2([selectedItem, content]),
      [focusFirst2, selectedItem, content]
    );
    React34.useEffect(() => {
      isPositioned && focusSelectedItem();
    }, [isPositioned, focusSelectedItem]);
    let { onOpenChange, triggerPointerDownPosRef } = context;
    React34.useEffect(() => {
      if (content) {
        let pointerMoveDelta = { x: 0, y: 0 }, handlePointerMove = /* @__PURE__ */ __name24((event) => {
          pointerMoveDelta = {
            x: Math.abs(Math.round(event.pageX) - (triggerPointerDownPosRef.current?.x ?? 0)),
            y: Math.abs(Math.round(event.pageY) - (triggerPointerDownPosRef.current?.y ?? 0))
          };
        }, "handlePointerMove"), handlePointerUp = /* @__PURE__ */ __name24((event) => {
          pointerMoveDelta.x <= 10 && pointerMoveDelta.y <= 10 ? event.preventDefault() : event.composedPath().includes(content) || onOpenChange(!1), document.removeEventListener("pointermove", handlePointerMove), triggerPointerDownPosRef.current = null;
        }, "handlePointerUp");
        return triggerPointerDownPosRef.current !== null && (document.addEventListener("pointermove", handlePointerMove), document.addEventListener("pointerup", handlePointerUp, { capture: !0, once: !0 })), () => {
          document.removeEventListener("pointermove", handlePointerMove), document.removeEventListener("pointerup", handlePointerUp, { capture: !0 });
        };
      }
    }, [content, onOpenChange, triggerPointerDownPosRef]), React34.useEffect(() => {
      let close = /* @__PURE__ */ __name24(() => onOpenChange(!1), "close");
      return window.addEventListener("blur", close), window.addEventListener("resize", close), () => {
        window.removeEventListener("blur", close), window.removeEventListener("resize", close);
      };
    }, [onOpenChange]);
    let [searchRef, handleTypeaheadSearch] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.ref.current === document.activeElement), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem && setTimeout(() => nextItem.ref.current?.focus());
    }), itemRefCallback = React34.useCallback(
      (node, value, disabled) => {
        let isFirstValidItem = !firstValidItemFoundRef.current && !disabled;
        (context.value !== void 0 && context.value === value || isFirstValidItem) && (setSelectedItem(node), isFirstValidItem && (firstValidItemFoundRef.current = !0));
      },
      [context.value]
    ), handleItemLeave = React34.useCallback(() => content?.focus(), [content]), itemTextRefCallback = React34.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Combination_default, { as: Slot2, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
            children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents: !0,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside: (event) => event.preventDefault(),
                onDismiss: () => context.onOpenChange(!1),
                children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
                        setTimeout(() => focusFirst2(candidateNodes)), event.preventDefault();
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
), SelectItemAlignedPosition = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeSelect, onPlaced, ...popperProps } = props, context = useSelectContext(CONTENT_NAME3, __scopeSelect), contentContext = useSelectContentContext(CONTENT_NAME3, __scopeSelect), [contentWrapper, setContentWrapper] = React34.useState(null), [content, setContent] = React34.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), getItems = useCollection(__scopeSelect), shouldExpandOnScrollRef = React34.useRef(!1), shouldRepositionRef = React34.useRef(!0), { viewport, selectedItem, selectedItemText, focusSelectedItem } = contentContext, position = React34.useCallback(() => {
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
  let [contentZIndex, setContentZIndex] = React34.useState();
  useLayoutEffect2(() => {
    content && setContentZIndex(window.getComputedStyle(content).zIndex);
  }, [content]);
  let handleScrollButtonChange = React34.useCallback(
    (node) => {
      node && shouldRepositionRef.current === !0 && (position(), focusSelectedItem?.(), shouldRepositionRef.current = !1);
    },
    [position, focusSelectedItem]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    SelectViewportProvider,
    {
      scope: __scopeSelect,
      contentWrapper,
      shouldExpandOnScrollRef,
      onScrollButtonChange: handleScrollButtonChange,
      children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
        "div",
        {
          ref: setContentWrapper,
          style: {
            display: "flex",
            flexDirection: "column",
            position: "fixed",
            zIndex: contentZIndex
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "SelectItemAlignedPosition")), SelectPopperPosition = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let {
    __scopeSelect,
    align = "start",
    collisionPadding = CONTENT_MARGIN,
    ...popperProps
  } = props, popperScope = usePopperScope(__scopeSelect);
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "SelectPopperPosition")), [SelectViewportProvider, useSelectViewportContext] = createSelectContext(CONTENT_NAME3, {}), VIEWPORT_NAME = "SelectViewport", SelectViewport = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, nonce, ...viewportProps } = props, contentContext = useSelectContentContext(VIEWPORT_NAME, __scopeSelect), viewportContext = useSelectViewportContext(VIEWPORT_NAME, __scopeSelect), composedRefs = useComposedRefs(forwardedRef, contentContext.onViewportChange), prevScrollTopRef = React34.useRef(0);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
        "style",
        {
          dangerouslySetInnerHTML: {
            __html: "[data-radix-select-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-select-viewport]::-webkit-scrollbar{display:none}"
          },
          nonce
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), GROUP_NAME = "SelectGroup", [SelectGroupContextProvider, useSelectGroupContext] = createSelectContext(GROUP_NAME), SelectGroup = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, ...groupProps } = props, groupId = useId();
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(SelectGroupContextProvider, { scope: __scopeSelect, id: groupId, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.div, { role: "group", "aria-labelledby": groupId, ...groupProps, ref: forwardedRef }) });
  }, "SelectGroup")
), LABEL_NAME = "SelectLabel", SelectLabel = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, ...labelProps } = props, groupContext = useSelectGroupContext(LABEL_NAME, __scopeSelect);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.div, { id: groupContext.id, ...labelProps, ref: forwardedRef });
  }, "SelectLabel")
), ITEM_NAME = "SelectItem", [SelectItemContextProvider, useSelectItemContext] = createSelectContext(ITEM_NAME), SelectItem = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let {
      __scopeSelect,
      value,
      disabled = !1,
      textValue: textValueProp,
      ...itemProps
    } = props, context = useSelectContext(ITEM_NAME, __scopeSelect), contentContext = useSelectContentContext(ITEM_NAME, __scopeSelect), isSelected = context.value === value, [textValue, setTextValue] = React34.useState(textValueProp ?? ""), [isFocused, setIsFocused] = React34.useState(!1), handleItemRefCallback = useCallbackRef(
      (node) => contentContext.itemRefCallback?.(node, value, disabled)
    ), composedRefs = useComposedRefs(forwardedRef, handleItemRefCallback), textId = useId(), pointerTypeRef = React34.useRef("touch"), handleSelect = /* @__PURE__ */ __name24(() => {
      disabled || (context.onValueChange(value), context.onOpenChange(!1));
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      SelectItemContextProvider,
      {
        scope: __scopeSelect,
        value,
        disabled,
        textId,
        isSelected,
        onItemTextChange: React34.useCallback((node) => {
          setTextValue((prevTextValue) => prevTextValue || (node?.textContent ?? "").trim());
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          Collection.ItemSlot,
          {
            scope: __scopeSelect,
            value,
            disabled,
            textValue,
            children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
                  disabled || event.target !== event.currentTarget || contentContext.searchRef?.current !== "" && event.key === " " || (SELECTION_KEYS.includes(event.key) && handleSelect(), event.key === " " && event.preventDefault());
                })
              }
            )
          }
        )
      }
    );
  }, "SelectItem")
), ITEM_TEXT_NAME = "SelectItemText", SelectItemText = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, className, style, ...itemTextProps } = props, context = useSelectContext(ITEM_TEXT_NAME, __scopeSelect), contentContext = useSelectContentContext(ITEM_TEXT_NAME, __scopeSelect), itemContext = useSelectItemContext(ITEM_TEXT_NAME, __scopeSelect), nativeOptionsContext = useSelectNativeOptionsContext(ITEM_TEXT_NAME, __scopeSelect), [itemTextNode, setItemTextNode] = React34.useState(null), handleItemTextRefCallback = useCallbackRef(
      (node) => contentContext.itemTextRefCallback?.(node, itemContext.value, itemContext.disabled)
    ), composedRefs = useComposedRefs(
      forwardedRef,
      setItemTextNode,
      itemContext.onItemTextChange,
      handleItemTextRefCallback
    ), textContent = itemTextNode?.textContent, nativeOption = React34.useMemo(
      () => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: itemContext.value, disabled: itemContext.disabled, children: textContent }, itemContext.value),
      [itemContext.disabled, itemContext.value, textContent]
    ), { onNativeOptionAdd, onNativeOptionRemove } = nativeOptionsContext;
    return useLayoutEffect2(() => (onNativeOptionAdd(nativeOption), () => onNativeOptionRemove(nativeOption)), [onNativeOptionAdd, onNativeOptionRemove, nativeOption]), /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.span, { id: itemContext.textId, ...itemTextProps, ref: composedRefs }),
      itemContext.isSelected && context.valueNode && !context.valueNodeHasChildren && !shouldShowPlaceholder(context.value) ? ReactDOM4.createPortal(itemTextProps.children, context.valueNode) : null
    ] });
  }, "SelectItemText")
), ITEM_INDICATOR_NAME = "SelectItemIndicator", SelectItemIndicator = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, ...itemIndicatorProps } = props;
    return useSelectItemContext(ITEM_INDICATOR_NAME, __scopeSelect).isSelected ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.span, { "aria-hidden": !0, ...itemIndicatorProps, ref: forwardedRef }) : null;
  }, "SelectItemIndicator")
), SCROLL_UP_BUTTON_NAME = "SelectScrollUpButton", SelectScrollUpButton = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), [canScrollUp, setCanScrollUp] = React34.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let canScrollUp2 = viewport.scrollTop > 0;
        setCanScrollUp(canScrollUp2);
      };
      var handleScroll2 = handleScroll22;
      __name24(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollUp ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "SelectScrollUpButton")), SCROLL_DOWN_BUTTON_NAME = "SelectScrollDownButton", SelectScrollDownButton = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), [canScrollDown, setCanScrollDown] = React34.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let maxScroll = viewport.scrollHeight - viewport.clientHeight, canScrollDown2 = Math.ceil(viewport.scrollTop) < maxScroll;
        setCanScrollDown(canScrollDown2);
      };
      var handleScroll2 = handleScroll22;
      __name24(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollDown ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "SelectScrollDownButton")), SelectScrollButtonImpl = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeSelect, onAutoScroll, ...scrollIndicatorProps } = props, contentContext = useSelectContentContext("SelectScrollButton", __scopeSelect), autoScrollTimerRef = React34.useRef(null), getItems = useCollection(__scopeSelect), clearAutoScrollTimer = React34.useCallback(() => {
    autoScrollTimerRef.current !== null && (window.clearInterval(autoScrollTimerRef.current), autoScrollTimerRef.current = null);
  }, []);
  return React34.useEffect(() => () => clearAutoScrollTimer(), [clearAutoScrollTimer]), useLayoutEffect2(() => {
    getItems().find((item) => item.ref.current === document.activeElement)?.ref.current?.scrollIntoView({ block: "nearest" });
  }, [getItems]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "SelectScrollButtonImpl")), SelectSeparator = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.div, { "aria-hidden": !0, ...separatorProps, ref: forwardedRef });
  }, "SelectSeparator")
), ARROW_NAME2 = "SelectArrow", SelectArrow = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeSelect, ...arrowProps } = props, popperScope = usePopperScope(__scopeSelect);
    return useSelectContentContext(ARROW_NAME2, __scopeSelect).position === "popper" ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef }) : null;
  }, "SelectArrow")
), BUBBLE_INPUT_NAME = "SelectBubbleInput", SelectBubbleInput = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function({ __scopeSelect, ...props }, forwardedRef) {
    let context = useSelectContext(BUBBLE_INPUT_NAME, __scopeSelect), { value, onValueChange, required, disabled, name, autoComplete, form } = context, { nativeOptions, nativeSelectKey } = context, ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), selectValue = value ?? "", prevValue = usePrevious(selectValue), hasEmptyValueOption = Array.from(nativeOptions).some(
      (option) => (option.props.value ?? "") === ""
    );
    return React34.useEffect(() => {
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
    }, [prevValue, selectValue]), /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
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
          shouldShowPlaceholder(value) && !hasEmptyValueOption ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "" }) : null,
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
__name24(isFunction2, "isFunction");
function shouldShowPlaceholder(value) {
  return value === "" || value === void 0;
}
__name24(shouldShowPlaceholder, "shouldShowPlaceholder");
function useTypeaheadSearch(onSearchChange) {
  let handleSearchChange = useCallbackRef(onSearchChange), searchRef = React34.useRef(""), timerRef = React34.useRef(0), handleTypeaheadSearch = React34.useCallback(
    (key) => {
      let search = searchRef.current + key;
      handleSearchChange(search), (/* @__PURE__ */ __name24((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search);
    },
    [handleSearchChange]
  ), resetTypeahead = React34.useCallback(() => {
    searchRef.current = "", window.clearTimeout(timerRef.current);
  }, []);
  return React34.useEffect(() => () => window.clearTimeout(timerRef.current), []), [searchRef, handleTypeaheadSearch, resetTypeahead];
}
__name24(useTypeaheadSearch, "useTypeaheadSearch");
function findNextItem(items, search, currentItem) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentItemIndex = currentItem ? items.indexOf(currentItem) : -1, wrappedItems = wrapArray(items, Math.max(currentItemIndex, 0));
  normalizedSearch.length === 1 && (wrappedItems = wrappedItems.filter((v) => v !== currentItem));
  let nextItem = wrappedItems.find(
    (item) => item.textValue.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextItem !== currentItem ? nextItem : void 0;
}
__name24(findNextItem, "findNextItem");
function wrapArray(array2, startIndex) {
  return array2.map((_, index2) => array2[(startIndex + index2) % array2.length]);
}
__name24(wrapArray, "wrapArray");

// node_modules/@radix-ui/react-tooltip/dist/index.mjs
var dist_exports5 = {};
__export(dist_exports5, {
  Arrow: () => Arrow22,
  Content: () => Content2,
  Portal: () => Portal3,
  Provider: () => Provider,
  Root: () => Root3,
  Tooltip: () => Tooltip,
  TooltipArrow: () => TooltipArrow,
  TooltipContent: () => TooltipContent,
  TooltipPortal: () => TooltipPortal,
  TooltipProvider: () => TooltipProvider,
  TooltipTrigger: () => TooltipTrigger,
  Trigger: () => Trigger,
  createTooltipScope: () => createTooltipScope
});
var React35 = __toESM(require("react"), 1);
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 }), [createTooltipContext, createTooltipScope] = createContextScope("Tooltip", [
  createPopperScope
]), usePopperScope2 = createPopperScope(), PROVIDER_NAME = "TooltipProvider", DEFAULT_DELAY_DURATION = 700, TOOLTIP_OPEN = "tooltip.open", [TooltipProviderContextProvider, useTooltipProviderContext] = createTooltipContext(PROVIDER_NAME), TooltipProvider = /* @__PURE__ */ __name25((props) => {
  let {
    __scopeTooltip,
    delayDuration = DEFAULT_DELAY_DURATION,
    skipDelayDuration = 300,
    disableHoverableContent = !1,
    children
  } = props, isOpenDelayedRef = React35.useRef(!0), isPointerInTransitRef = React35.useRef(!1), skipDelayTimerRef = React35.useRef(0);
  return React35.useEffect(() => {
    let skipDelayTimer = skipDelayTimerRef.current;
    return () => window.clearTimeout(skipDelayTimer);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    TooltipProviderContextProvider,
    {
      scope: __scopeTooltip,
      isOpenDelayedRef,
      delayDuration,
      onOpen: React35.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), isOpenDelayedRef.current = !1);
      }, [skipDelayDuration]),
      onClose: React35.useCallback(() => {
        skipDelayDuration <= 0 || (window.clearTimeout(skipDelayTimerRef.current), skipDelayTimerRef.current = window.setTimeout(
          () => isOpenDelayedRef.current = !0,
          skipDelayDuration
        ));
      }, [skipDelayDuration]),
      isPointerInTransitRef,
      onPointerInTransitChange: React35.useCallback((inTransit) => {
        isPointerInTransitRef.current = inTransit;
      }, []),
      disableHoverableContent,
      children
    }
  );
}, "TooltipProvider"), TOOLTIP_NAME = "Tooltip", [TooltipContextProvider, useTooltipContext] = createTooltipContext(TOOLTIP_NAME), Tooltip = /* @__PURE__ */ __name25((props) => {
  let {
    __scopeTooltip,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    disableHoverableContent: disableHoverableContentProp,
    delayDuration: delayDurationProp
  } = props, providerContext = useTooltipProviderContext(TOOLTIP_NAME, props.__scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), [trigger, setTrigger] = React35.useState(null), [contentIdState, setContentId] = React35.useState(void 0), generatedContentId = useId(), openTimerRef = React35.useRef(0), disableHoverableContent = disableHoverableContentProp ?? providerContext.disableHoverableContent, delayDuration = delayDurationProp ?? providerContext.delayDuration, wasOpenDelayedRef = React35.useRef(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: /* @__PURE__ */ __name25((open2) => {
      open2 ? (providerContext.onOpen(), document.dispatchEvent(new CustomEvent(TOOLTIP_OPEN))) : providerContext.onClose(), onOpenChange?.(open2);
    }, "onChange"),
    caller: TOOLTIP_NAME
  }), stateAttribute = React35.useMemo(() => open ? wasOpenDelayedRef.current ? "delayed-open" : "instant-open" : "closed", [open]), handleOpen = React35.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, wasOpenDelayedRef.current = !1, setOpen(!0);
  }, [setOpen]), handleClose = React35.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = 0, setOpen(!1);
  }, [setOpen]), handleDelayedOpen = React35.useCallback(() => {
    window.clearTimeout(openTimerRef.current), openTimerRef.current = window.setTimeout(() => {
      wasOpenDelayedRef.current = !0, setOpen(!0), openTimerRef.current = 0;
    }, delayDuration);
  }, [delayDuration, setOpen]);
  return React35.useEffect(() => () => {
    openTimerRef.current && (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
  }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    TooltipContextProvider,
    {
      scope: __scopeTooltip,
      contentId: contentIdState ?? generatedContentId,
      setContentId,
      open,
      stateAttribute,
      trigger,
      onTriggerChange: setTrigger,
      onTriggerEnter: React35.useCallback(() => {
        providerContext.isOpenDelayedRef.current ? handleDelayedOpen() : handleOpen();
      }, [providerContext.isOpenDelayedRef, handleDelayedOpen, handleOpen]),
      onTriggerLeave: React35.useCallback(() => {
        disableHoverableContent ? handleClose() : (window.clearTimeout(openTimerRef.current), openTimerRef.current = 0);
      }, [handleClose, disableHoverableContent]),
      onOpen: handleOpen,
      onClose: handleClose,
      disableHoverableContent,
      children
    }
  ) });
}, "Tooltip"), TRIGGER_NAME3 = "TooltipTrigger", TooltipTrigger = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeTooltip, ...triggerProps } = props, context = useTooltipContext(TRIGGER_NAME3, __scopeTooltip), providerContext = useTooltipProviderContext(TRIGGER_NAME3, __scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref, context.onTriggerChange), isPointerDownRef = React35.useRef(!1), hasPointerMoveOpenedRef = React35.useRef(!1), handlePointerUp = React35.useCallback(() => isPointerDownRef.current = !1, []);
    return React35.useEffect(() => () => document.removeEventListener("pointerup", handlePointerUp), [handlePointerUp]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), PORTAL_NAME3 = "TooltipPortal", [PortalProvider3, usePortalContext3] = createTooltipContext(PORTAL_NAME3, {
  forceMount: void 0
}), TooltipPortal = /* @__PURE__ */ __name25((props) => {
  let { __scopeTooltip, forceMount, children, container } = props, context = useTooltipContext(PORTAL_NAME3, __scopeTooltip);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PortalProvider3, { scope: __scopeTooltip, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "TooltipPortal"), CONTENT_NAME4 = "TooltipContent", TooltipContent = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let portalContext = usePortalContext3(CONTENT_NAME4, props.__scopeTooltip), { forceMount = portalContext.forceMount, side = "top", ...contentProps } = props, context = useTooltipContext(CONTENT_NAME4, props.__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: context.disableHoverableContent ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(TooltipContentImpl, { side, ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(TooltipContentHoverable, { side, ...contentProps, ref: forwardedRef }) });
  }, "TooltipContent")
), TooltipContentHoverable = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name25(function(props, forwardedRef) {
  let context = useTooltipContext(CONTENT_NAME4, props.__scopeTooltip), providerContext = useTooltipProviderContext(CONTENT_NAME4, props.__scopeTooltip), ref = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [pointerGraceArea, setPointerGraceArea] = React35.useState(null), { trigger, onClose } = context, content = ref.current, { onPointerInTransitChange } = providerContext, handleRemoveGraceArea = React35.useCallback(() => {
    setPointerGraceArea(null), onPointerInTransitChange(!1);
  }, [onPointerInTransitChange]), handleCreateGraceArea = React35.useCallback(
    (event, hoverTarget) => {
      let currentTarget = event.currentTarget, exitPoint = { x: event.clientX, y: event.clientY }, exitSide = getExitSideFromRect(exitPoint, currentTarget.getBoundingClientRect()), paddedExitPoints = getPaddedExitPoints(exitPoint, exitSide), hoverTargetPoints = getPointsFromRect(hoverTarget.getBoundingClientRect()), graceArea = getHull([...paddedExitPoints, ...hoverTargetPoints]);
      setPointerGraceArea(graceArea), onPointerInTransitChange(!0);
    },
    [onPointerInTransitChange]
  );
  return React35.useEffect(() => () => handleRemoveGraceArea(), [handleRemoveGraceArea]), React35.useEffect(() => {
    if (trigger && content) {
      let handleTriggerLeave = /* @__PURE__ */ __name25((event) => handleCreateGraceArea(event, content), "handleTriggerLeave"), handleContentLeave = /* @__PURE__ */ __name25((event) => handleCreateGraceArea(event, trigger), "handleContentLeave");
      return trigger.addEventListener("pointerleave", handleTriggerLeave), content.addEventListener("pointerleave", handleContentLeave), () => {
        trigger.removeEventListener("pointerleave", handleTriggerLeave), content.removeEventListener("pointerleave", handleContentLeave);
      };
    }
  }, [trigger, content, handleCreateGraceArea, handleRemoveGraceArea]), React35.useEffect(() => {
    if (pointerGraceArea) {
      let handleTrackPointerGrace = /* @__PURE__ */ __name25((event) => {
        let target = event.target, pointerPosition = { x: event.clientX, y: event.clientY }, hasEnteredTarget = trigger?.contains(target) || content?.contains(target), isPointerOutsideGraceArea = !isPointInPolygon(pointerPosition, pointerGraceArea);
        hasEnteredTarget ? handleRemoveGraceArea() : isPointerOutsideGraceArea && (handleRemoveGraceArea(), onClose());
      }, "handleTrackPointerGrace");
      return document.addEventListener("pointermove", handleTrackPointerGrace), () => document.removeEventListener("pointermove", handleTrackPointerGrace);
    }
  }, [trigger, content, pointerGraceArea, onClose, handleRemoveGraceArea]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(TooltipContentImpl, { ...props, ref: composedRefs });
}, "TooltipContentHoverable")), Slottable = createSlottable("TooltipContent"), TooltipContentImpl = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let {
      __scopeTooltip,
      children,
      "aria-label": ariaLabel,
      id: idProp,
      onEscapeKeyDown,
      onPointerDownOutside,
      ...contentProps
    } = props, context = useTooltipContext(CONTENT_NAME4, __scopeTooltip), popperScope = usePopperScope2(__scopeTooltip), { onClose } = context;
    React35.useEffect(() => (document.addEventListener(TOOLTIP_OPEN, onClose), () => document.removeEventListener(TOOLTIP_OPEN, onClose)), [onClose]), React35.useEffect(() => {
      if (context.trigger) {
        let handleScroll2 = /* @__PURE__ */ __name25((event) => {
          event.target instanceof Node && event.target.contains(context.trigger) && onClose();
        }, "handleScroll");
        return window.addEventListener("scroll", handleScroll2, { capture: !0 }), () => window.removeEventListener("scroll", handleScroll2, { capture: !0 });
      }
    }, [context.trigger, onClose]);
    let { setContentId } = context;
    return useLayoutEffect2(() => (setContentId(idProp), () => {
      setContentId(void 0);
    }), [idProp, setContentId]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      DismissableLayer,
      {
        asChild: !0,
        disableOutsidePointerEvents: !1,
        onEscapeKeyDown,
        onPointerDownOutside,
        onFocusOutside: (event) => event.preventDefault(),
        onDismiss: onClose,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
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
              /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Slottable, { children }),
              ariaLabel ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root, { id: context.contentId, role: "tooltip", children: ariaLabel }) : null
            ]
          }
        )
      }
    );
  }, "TooltipContentImpl")
), TooltipArrow = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopeTooltip, ...arrowProps } = props, popperScope = usePopperScope2(__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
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
__name25(getExitSideFromRect, "getExitSideFromRect");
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
__name25(getPaddedExitPoints, "getPaddedExitPoints");
function getPointsFromRect(rect) {
  let { top, right, bottom, left } = rect;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
}
__name25(getPointsFromRect, "getPointsFromRect");
function isPointInPolygon(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name25(isPointInPolygon, "isPointInPolygon");
function getHull(points) {
  let newPoints = points.slice();
  return newPoints.sort((a, b) => a.x < b.x ? -1 : a.x > b.x ? 1 : a.y < b.y ? -1 : a.y > b.y ? 1 : 0), getHullPresorted(newPoints);
}
__name25(getHull, "getHull");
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
__name25(getHullPresorted, "getHullPresorted");
var Provider = TooltipProvider, Root3 = Tooltip, Trigger = TooltipTrigger, Portal3 = TooltipPortal, Content2 = TooltipContent, Arrow22 = TooltipArrow;

// node_modules/@date-fns/tz/tzName/index.js
function tzName(timeZone, date, format2 = "long") {
  return new Intl.DateTimeFormat("en-US", {
    // Enforces engine to render the time. Without the option JavaScriptCore omits it.
    hour: "numeric",
    timeZone,
    timeZoneName: format2
  }).format(date).split(/\s/g).slice(2).join(" ");
}

// node_modules/@date-fns/tz/tzOffset/index.js
var offsetFormatCache = {}, offsetCache = {};
function tzOffset(timeZone, date) {
  try {
    let offsetStr = (offsetFormatCache[timeZone] ||= new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset"
    }).format)(date).split("GMT")[1];
    return offsetStr in offsetCache ? offsetCache[offsetStr] : calcOffset(offsetStr, offsetStr.split(":"));
  } catch {
    if (timeZone in offsetCache) return offsetCache[timeZone];
    let captures = timeZone?.match(offsetRe);
    return captures ? calcOffset(timeZone, captures.slice(1)) : NaN;
  }
}
var offsetRe = /([+-]\d\d):?(\d\d)?/;
function calcOffset(cacheStr, values) {
  let hours = +(values[0] || 0), minutes = +(values[1] || 0), seconds = +(values[2] || 0) / 60;
  return offsetCache[cacheStr] = hours * 60 + minutes > 0 ? hours * 60 + minutes + seconds : hours * 60 - minutes - seconds;
}

// node_modules/@date-fns/tz/date/mini.js
var TZDateMini = class _TZDateMini extends Date {
  //#region static
  constructor(...args) {
    super(), args.length > 1 && typeof args[args.length - 1] == "string" && (this.timeZone = args.pop()), this.internal = /* @__PURE__ */ new Date(), isNaN(tzOffset(this.timeZone, this)) ? this.setTime(NaN) : args.length ? typeof args[0] == "number" && (args.length === 1 || args.length === 2 && typeof args[1] != "number") ? this.setTime(args[0]) : typeof args[0] == "string" ? this.setTime(+new Date(args[0])) : args[0] instanceof Date ? this.setTime(+args[0]) : (this.setTime(+new Date(...args)), adjustToSystemTZ(this, args)) : this.setTime(Date.now());
  }
  static tz(tz, ...args) {
    return args.length ? new _TZDateMini(...args, tz) : new _TZDateMini(Date.now(), tz);
  }
  //#endregion
  //#region time zone
  withTimeZone(timeZone) {
    return new _TZDateMini(+this, timeZone);
  }
  getTimezoneOffset() {
    let offset4 = -tzOffset(this.timeZone, this);
    return offset4 > 0 ? Math.floor(offset4) : Math.ceil(offset4);
  }
  //#endregion
  //#region time
  setTime(_time) {
    return Date.prototype.setTime.apply(this, arguments), syncToInternal(this), +this;
  }
  //#endregion
  //#region date-fns integration
  [/* @__PURE__ */ Symbol.for("constructDateFrom")](date) {
    return new _TZDateMini(+new Date(date), this.timeZone);
  }
  //#endregion
}, re = /^(get|set)(?!UTC)/;
Object.getOwnPropertyNames(Date.prototype).forEach((method) => {
  if (!re.test(method)) return;
  let utcMethod = method.replace(re, "$1UTC");
  TZDateMini.prototype[utcMethod] && (method.startsWith("get") ? TZDateMini.prototype[method] = function() {
    return this.internal[utcMethod]();
  } : (TZDateMini.prototype[method] = function() {
    return Date.prototype[utcMethod].apply(this.internal, arguments), syncFromInternal(this), +this;
  }, TZDateMini.prototype[utcMethod] = function() {
    return Date.prototype[utcMethod].apply(this, arguments), syncToInternal(this), +this;
  }));
});
function syncToInternal(date) {
  date.internal.setTime(+date), date.internal.setUTCSeconds(date.internal.getUTCSeconds() - // Round after converting minutes to seconds to avoid fractional offset
  // precision errors from historical offsets.
  Math.round(-tzOffset(date.timeZone, date) * 60));
}
function syncFromInternal(date) {
  Date.prototype.setFullYear.call(date, date.internal.getUTCFullYear(), date.internal.getUTCMonth(), date.internal.getUTCDate()), Date.prototype.setHours.call(date, date.internal.getUTCHours(), date.internal.getUTCMinutes(), date.internal.getUTCSeconds(), date.internal.getUTCMilliseconds()), adjustToSystemTZ(date);
}
function adjustToSystemTZ(date, constructorArgs) {
  let expectedInternalTime = Array.isArray(constructorArgs) ? constructorArgsToInternalTime(constructorArgs) : +date.internal, offsetWithSeconds = tzOffset(date.timeZone, date), offset4 = offsetWithSeconds > 0 ? Math.floor(offsetWithSeconds) : Math.ceil(offsetWithSeconds), prevHour = /* @__PURE__ */ new Date(+date);
  prevHour.setUTCHours(prevHour.getUTCHours() - 1);
  let systemOffset = -(/* @__PURE__ */ new Date(+date)).getTimezoneOffset(), prevHourSystemOffset = -(/* @__PURE__ */ new Date(+prevHour)).getTimezoneOffset(), systemDSTChange = systemOffset - prevHourSystemOffset, systemOffsetForDiff = systemOffset;
  if (systemDSTChange && systemOffset !== offset4) {
    let systemHour = Date.prototype.getHours.apply(date), expectedHour = Array.isArray(constructorArgs) ? constructorArgs[3] || 0 : date.internal.getUTCHours();
    if (systemHour !== expectedHour) {
      let testDate = /* @__PURE__ */ new Date(+date), testOffsetDiff = systemOffset - offset4;
      testOffsetDiff && testDate.setUTCMinutes(testDate.getUTCMinutes() + testOffsetDiff);
      let testOffsetWithSeconds = tzOffset(date.timeZone, testDate);
      (testOffsetWithSeconds > 0 ? Math.floor(testOffsetWithSeconds) : Math.ceil(testOffsetWithSeconds)) === offset4 && (systemOffsetForDiff = prevHourSystemOffset);
    }
  }
  let offsetDiff = systemOffsetForDiff - offset4;
  offsetDiff && Date.prototype.setUTCMinutes.call(date, Date.prototype.getUTCMinutes.call(date) + offsetDiff);
  let systemDate = /* @__PURE__ */ new Date(+date);
  systemDate.setUTCSeconds(0);
  let systemSecondsOffset = systemOffset > 0 ? systemDate.getSeconds() : (systemDate.getSeconds() - 60) % 60, secondsOffset = Math.round(-(tzOffset(date.timeZone, date) * 60)) % 60;
  (secondsOffset || systemSecondsOffset) && Date.prototype.setUTCSeconds.call(date, Date.prototype.getUTCSeconds.call(date) + secondsOffset + systemSecondsOffset);
  let postOffsetWithSeconds = tzOffset(date.timeZone, date), postOffset = postOffsetWithSeconds > 0 ? Math.floor(postOffsetWithSeconds) : Math.ceil(postOffsetWithSeconds), postOffsetDiff = -(/* @__PURE__ */ new Date(+date)).getTimezoneOffset() - postOffset, offsetChanged = postOffset !== offset4, postDiff = postOffsetDiff - offsetDiff, targetDSTShift = postOffset - offset4, postOffsetCandidate = expectedInternalTime - postOffset * 60 * 1e3, normalizedTargetDSTGap = targetDSTShift > 0 && targetInternalTime(date) - expectedInternalTime === targetDSTShift * 60 * 1e3 && targetInternalTime(date, postOffsetCandidate) !== expectedInternalTime;
  if (offsetChanged && postDiff && !normalizedTargetDSTGap) {
    Date.prototype.setUTCMinutes.call(date, Date.prototype.getUTCMinutes.call(date) + postDiff);
    let newOffsetWithSeconds = tzOffset(date.timeZone, date), newOffset = newOffsetWithSeconds > 0 ? Math.floor(newOffsetWithSeconds) : Math.ceil(newOffsetWithSeconds), offsetChange = postOffset - newOffset;
    offsetChange && postDiff < 0 && Date.prototype.setUTCMinutes.call(date, Date.prototype.getUTCMinutes.call(date) + offsetChange);
  }
  syncToInternal(date);
  let drift = (constructorArgs ? expectedInternalTime : expectedInternalTime + secondsOffset * 1e3) - +date.internal;
  drift && Math.abs(drift) < 1800 * 1e3 && (Date.prototype.setTime.call(date, +date + drift), syncToInternal(date));
}
function constructorArgsToInternalTime(args) {
  return Date.UTC(args[0], args.length > 1 ? args[1] : 0, args.length > 2 ? args[2] : 1, ...args.slice(3));
}
function targetInternalTime(date, time) {
  let internal = new Date(time ?? +date);
  return internal.setUTCSeconds(internal.getUTCSeconds() - Math.round(-tzOffset(date.timeZone, internal) * 60)), +internal;
}

// node_modules/@date-fns/tz/date/index.js
var TZDate = class _TZDate extends TZDateMini {
  //#region static
  static tz(tz, ...args) {
    return args.length ? new _TZDate(...args, tz) : new _TZDate(Date.now(), tz);
  }
  //#endregion
  //#region representation
  toISOString() {
    let [sign, hours, minutes] = this.tzComponents(), tz = "".concat(sign).concat(hours, ":").concat(minutes);
    return this.internal.toISOString().slice(0, -1) + tz;
  }
  toString() {
    return "".concat(this.toDateString(), " ").concat(this.toTimeString());
  }
  toDateString() {
    let [day, date, month, year] = this.internal.toUTCString().split(" ");
    return "".concat(day?.slice(0, -1), " ").concat(month, " ").concat(date, " ").concat(year);
  }
  toTimeString() {
    let time = this.internal.toUTCString().split(" ")[4], [sign, hours, minutes] = this.tzComponents();
    return "".concat(time, " GMT").concat(sign).concat(hours).concat(minutes, " (").concat(tzName(this.timeZone, this), ")");
  }
  toLocaleString(locales, options2) {
    return Date.prototype.toLocaleString.call(this, locales, {
      ...options2,
      timeZone: options2?.timeZone || this.timeZone
    });
  }
  toLocaleDateString(locales, options2) {
    return Date.prototype.toLocaleDateString.call(this, locales, {
      ...options2,
      timeZone: options2?.timeZone || this.timeZone
    });
  }
  toLocaleTimeString(locales, options2) {
    return Date.prototype.toLocaleTimeString.call(this, locales, {
      ...options2,
      timeZone: options2?.timeZone || this.timeZone
    });
  }
  //#endregion
  //#region private
  tzComponents() {
    let offset4 = this.getTimezoneOffset(), sign = offset4 > 0 ? "-" : "+", hours = String(Math.floor(Math.abs(offset4) / 60)).padStart(2, "0"), minutes = String(Math.abs(offset4) % 60).padStart(2, "0");
    return [sign, hours, minutes];
  }
  //#endregion
  withTimeZone(timeZone) {
    return new _TZDate(+this, timeZone);
  }
  //#region date-fns integration
  [/* @__PURE__ */ Symbol.for("constructDateFrom")](date) {
    return new _TZDate(+new Date(date), this.timeZone);
  }
  //#endregion
};

// node_modules/date-fns/constants.js
var maxTime = Math.pow(10, 8) * 24 * 60 * 60 * 1e3, minTime = -maxTime, millisecondsInWeek = 6048e5, millisecondsInDay = 864e5;
var secondsInHour = 3600;
var secondsInDay = secondsInHour * 24, secondsInWeek = secondsInDay * 7, secondsInYear = secondsInDay * 365.2425, secondsInMonth = secondsInYear / 12, secondsInQuarter = secondsInMonth * 3, constructFromSymbol = /* @__PURE__ */ Symbol.for("constructDateFrom");

// node_modules/date-fns/constructFrom.js
function constructFrom(date, value) {
  return typeof date == "function" ? date(value) : date && typeof date == "object" && constructFromSymbol in date ? date[constructFromSymbol](value) : date instanceof Date ? new date.constructor(value) : new Date(value);
}

// node_modules/date-fns/toDate.js
function toDate(argument, context) {
  return constructFrom(context || argument, argument);
}

// node_modules/date-fns/addDays.js
function addDays(date, amount, options2) {
  let _date = toDate(date, options2?.in);
  return isNaN(amount) ? constructFrom(options2?.in || date, NaN) : (amount && _date.setDate(_date.getDate() + amount), _date);
}

// node_modules/date-fns/addMonths.js
function addMonths(date, amount, options2) {
  let _date = toDate(date, options2?.in);
  if (isNaN(amount)) return constructFrom(options2?.in || date, NaN);
  if (!amount)
    return _date;
  let dayOfMonth = _date.getDate(), endOfDesiredMonth = constructFrom(options2?.in || date, _date.getTime());
  endOfDesiredMonth.setMonth(_date.getMonth() + amount + 1, 0);
  let daysInMonth = endOfDesiredMonth.getDate();
  return dayOfMonth >= daysInMonth ? endOfDesiredMonth : (_date.setFullYear(
    endOfDesiredMonth.getFullYear(),
    endOfDesiredMonth.getMonth(),
    dayOfMonth
  ), _date);
}

// node_modules/date-fns/_lib/defaultOptions.js
var defaultOptions = {};
function getDefaultOptions() {
  return defaultOptions;
}

// node_modules/date-fns/startOfWeek.js
function startOfWeek(date, options2) {
  let defaultOptions2 = getDefaultOptions(), weekStartsOn = options2?.weekStartsOn ?? options2?.locale?.options?.weekStartsOn ?? defaultOptions2.weekStartsOn ?? defaultOptions2.locale?.options?.weekStartsOn ?? 0, _date = toDate(date, options2?.in), day = _date.getDay(), diff = (day < weekStartsOn ? 7 : 0) + day - weekStartsOn;
  return _date.setDate(_date.getDate() - diff), _date.setHours(0, 0, 0, 0), _date;
}

// node_modules/date-fns/startOfISOWeek.js
function startOfISOWeek(date, options2) {
  return startOfWeek(date, { ...options2, weekStartsOn: 1 });
}

// node_modules/date-fns/getISOWeekYear.js
function getISOWeekYear(date, options2) {
  let _date = toDate(date, options2?.in), year = _date.getFullYear(), fourthOfJanuaryOfNextYear = constructFrom(_date, 0);
  fourthOfJanuaryOfNextYear.setFullYear(year + 1, 0, 4), fourthOfJanuaryOfNextYear.setHours(0, 0, 0, 0);
  let startOfNextYear = startOfISOWeek(fourthOfJanuaryOfNextYear), fourthOfJanuaryOfThisYear = constructFrom(_date, 0);
  fourthOfJanuaryOfThisYear.setFullYear(year, 0, 4), fourthOfJanuaryOfThisYear.setHours(0, 0, 0, 0);
  let startOfThisYear = startOfISOWeek(fourthOfJanuaryOfThisYear);
  return _date.getTime() >= startOfNextYear.getTime() ? year + 1 : _date.getTime() >= startOfThisYear.getTime() ? year : year - 1;
}

// node_modules/date-fns/_lib/getTimezoneOffsetInMilliseconds.js
function getTimezoneOffsetInMilliseconds(date) {
  let _date = toDate(date), utcDate = new Date(
    Date.UTC(
      _date.getFullYear(),
      _date.getMonth(),
      _date.getDate(),
      _date.getHours(),
      _date.getMinutes(),
      _date.getSeconds(),
      _date.getMilliseconds()
    )
  );
  return utcDate.setUTCFullYear(_date.getFullYear()), +date - +utcDate;
}

// node_modules/date-fns/_lib/normalizeDates.js
function normalizeDates(context, ...dates) {
  let normalize = constructFrom.bind(
    null,
    context || dates.find((date) => typeof date == "object")
  );
  return dates.map(normalize);
}

// node_modules/date-fns/startOfDay.js
function startOfDay(date, options2) {
  let _date = toDate(date, options2?.in);
  return _date.setHours(0, 0, 0, 0), _date;
}

// node_modules/date-fns/differenceInCalendarDays.js
function differenceInCalendarDays(laterDate, earlierDate, options2) {
  let [laterDate_, earlierDate_] = normalizeDates(
    options2?.in,
    laterDate,
    earlierDate
  ), laterStartOfDay = startOfDay(laterDate_), earlierStartOfDay = startOfDay(earlierDate_), laterTimestamp = +laterStartOfDay - getTimezoneOffsetInMilliseconds(laterStartOfDay), earlierTimestamp = +earlierStartOfDay - getTimezoneOffsetInMilliseconds(earlierStartOfDay);
  return Math.round((laterTimestamp - earlierTimestamp) / millisecondsInDay);
}

// node_modules/date-fns/startOfISOWeekYear.js
function startOfISOWeekYear(date, options2) {
  let year = getISOWeekYear(date, options2), fourthOfJanuary = constructFrom(options2?.in || date, 0);
  return fourthOfJanuary.setFullYear(year, 0, 4), fourthOfJanuary.setHours(0, 0, 0, 0), startOfISOWeek(fourthOfJanuary);
}

// node_modules/date-fns/addWeeks.js
function addWeeks(date, amount, options2) {
  return addDays(date, amount * 7, options2);
}

// node_modules/date-fns/addYears.js
function addYears(date, amount, options2) {
  return addMonths(date, amount * 12, options2);
}

// node_modules/date-fns/max.js
function max2(dates, options2) {
  let result, context = options2?.in;
  return dates.forEach((date) => {
    !context && typeof date == "object" && (context = constructFrom.bind(null, date));
    let date_ = toDate(date, context);
    (!result || result < date_ || isNaN(+date_)) && (result = date_);
  }), constructFrom(context, result || NaN);
}

// node_modules/date-fns/min.js
function min2(dates, options2) {
  let result, context = options2?.in;
  return dates.forEach((date) => {
    !context && typeof date == "object" && (context = constructFrom.bind(null, date));
    let date_ = toDate(date, context);
    (!result || result > date_ || isNaN(+date_)) && (result = date_);
  }), constructFrom(context, result || NaN);
}

// node_modules/date-fns/isSameDay.js
function isSameDay(laterDate, earlierDate, options2) {
  let [dateLeft_, dateRight_] = normalizeDates(
    options2?.in,
    laterDate,
    earlierDate
  );
  return +startOfDay(dateLeft_) == +startOfDay(dateRight_);
}

// node_modules/date-fns/isDate.js
function isDate(value) {
  return value instanceof Date || typeof value == "object" && Object.prototype.toString.call(value) === "[object Date]";
}

// node_modules/date-fns/isValid.js
function isValid(date) {
  return !(!isDate(date) && typeof date != "number" || isNaN(+toDate(date)));
}

// node_modules/date-fns/differenceInCalendarMonths.js
function differenceInCalendarMonths(laterDate, earlierDate, options2) {
  let [laterDate_, earlierDate_] = normalizeDates(
    options2?.in,
    laterDate,
    earlierDate
  ), yearsDiff = laterDate_.getFullYear() - earlierDate_.getFullYear(), monthsDiff = laterDate_.getMonth() - earlierDate_.getMonth();
  return yearsDiff * 12 + monthsDiff;
}

// node_modules/date-fns/endOfMonth.js
function endOfMonth(date, options2) {
  let _date = toDate(date, options2?.in), month = _date.getMonth();
  return _date.setFullYear(_date.getFullYear(), month + 1, 0), _date.setHours(23, 59, 59, 999), _date;
}

// node_modules/date-fns/_lib/normalizeInterval.js
function normalizeInterval(context, interval) {
  let [start, end] = normalizeDates(context, interval.start, interval.end);
  return { start, end };
}

// node_modules/date-fns/eachMonthOfInterval.js
function eachMonthOfInterval(interval, options2) {
  let { start, end } = normalizeInterval(options2?.in, interval), reversed = +start > +end, endTime = reversed ? +start : +end, date = reversed ? end : start;
  date.setHours(0, 0, 0, 0), date.setDate(1);
  let step = options2?.step ?? 1;
  if (!step) return [];
  step < 0 && (step = -step, reversed = !reversed);
  let dates = [];
  for (; +date <= endTime; )
    dates.push(constructFrom(start, date)), date.setMonth(date.getMonth() + step);
  return reversed ? dates.reverse() : dates;
}

// node_modules/date-fns/startOfMonth.js
function startOfMonth(date, options2) {
  let _date = toDate(date, options2?.in);
  return _date.setDate(1), _date.setHours(0, 0, 0, 0), _date;
}

// node_modules/date-fns/endOfYear.js
function endOfYear(date, options2) {
  let _date = toDate(date, options2?.in), year = _date.getFullYear();
  return _date.setFullYear(year + 1, 0, 0), _date.setHours(23, 59, 59, 999), _date;
}

// node_modules/date-fns/startOfYear.js
function startOfYear(date, options2) {
  let date_ = toDate(date, options2?.in);
  return date_.setFullYear(date_.getFullYear(), 0, 1), date_.setHours(0, 0, 0, 0), date_;
}

// node_modules/date-fns/eachYearOfInterval.js
function eachYearOfInterval(interval, options2) {
  let { start, end } = normalizeInterval(options2?.in, interval), reversed = +start > +end, endTime = reversed ? +start : +end, date = reversed ? end : start;
  date.setHours(0, 0, 0, 0), date.setMonth(0, 1);
  let step = options2?.step ?? 1;
  if (!step) return [];
  step < 0 && (step = -step, reversed = !reversed);
  let dates = [];
  for (; +date <= endTime; )
    dates.push(constructFrom(start, date)), date.setFullYear(date.getFullYear() + step);
  return reversed ? dates.reverse() : dates;
}

// node_modules/date-fns/endOfWeek.js
function endOfWeek(date, options2) {
  let defaultOptions2 = getDefaultOptions(), weekStartsOn = options2?.weekStartsOn ?? options2?.locale?.options?.weekStartsOn ?? defaultOptions2.weekStartsOn ?? defaultOptions2.locale?.options?.weekStartsOn ?? 0, _date = toDate(date, options2?.in), day = _date.getDay(), diff = (day < weekStartsOn ? -7 : 0) + 6 - (day - weekStartsOn);
  return _date.setDate(_date.getDate() + diff), _date.setHours(23, 59, 59, 999), _date;
}

// node_modules/date-fns/endOfISOWeek.js
function endOfISOWeek(date, options2) {
  return endOfWeek(date, { ...options2, weekStartsOn: 1 });
}

// node_modules/date-fns/locale/en-US/_lib/formatDistance.js
var formatDistanceLocale = {
  lessThanXSeconds: {
    one: "less than a second",
    other: "less than {{count}} seconds"
  },
  xSeconds: {
    one: "1 second",
    other: "{{count}} seconds"
  },
  halfAMinute: "half a minute",
  lessThanXMinutes: {
    one: "less than a minute",
    other: "less than {{count}} minutes"
  },
  xMinutes: {
    one: "1 minute",
    other: "{{count}} minutes"
  },
  aboutXHours: {
    one: "about 1 hour",
    other: "about {{count}} hours"
  },
  xHours: {
    one: "1 hour",
    other: "{{count}} hours"
  },
  xDays: {
    one: "1 day",
    other: "{{count}} days"
  },
  aboutXWeeks: {
    one: "about 1 week",
    other: "about {{count}} weeks"
  },
  xWeeks: {
    one: "1 week",
    other: "{{count}} weeks"
  },
  aboutXMonths: {
    one: "about 1 month",
    other: "about {{count}} months"
  },
  xMonths: {
    one: "1 month",
    other: "{{count}} months"
  },
  aboutXYears: {
    one: "about 1 year",
    other: "about {{count}} years"
  },
  xYears: {
    one: "1 year",
    other: "{{count}} years"
  },
  overXYears: {
    one: "over 1 year",
    other: "over {{count}} years"
  },
  almostXYears: {
    one: "almost 1 year",
    other: "almost {{count}} years"
  }
}, formatDistance = (token, count3, options2) => {
  let result, tokenValue = formatDistanceLocale[token];
  return typeof tokenValue == "string" ? result = tokenValue : count3 === 1 ? result = tokenValue.one : result = tokenValue.other.replace("{{count}}", count3.toString()), options2?.addSuffix ? options2.comparison && options2.comparison > 0 ? "in " + result : result + " ago" : result;
};

// node_modules/date-fns/locale/_lib/buildFormatLongFn.js
function buildFormatLongFn(args) {
  return (options2 = {}) => {
    let width = options2.width ? String(options2.width) : args.defaultWidth;
    return args.formats[width] || args.formats[args.defaultWidth];
  };
}

// node_modules/date-fns/locale/en-US/_lib/formatLong.js
var dateFormats = {
  full: "EEEE, MMMM do, y",
  long: "MMMM do, y",
  medium: "MMM d, y",
  short: "MM/dd/yyyy"
}, timeFormats = {
  full: "h:mm:ss a zzzz",
  long: "h:mm:ss a z",
  medium: "h:mm:ss a",
  short: "h:mm a"
}, dateTimeFormats = {
  full: "{{date}} 'at' {{time}}",
  long: "{{date}} 'at' {{time}}",
  medium: "{{date}}, {{time}}",
  short: "{{date}}, {{time}}"
}, formatLong = {
  date: buildFormatLongFn({
    formats: dateFormats,
    defaultWidth: "full"
  }),
  time: buildFormatLongFn({
    formats: timeFormats,
    defaultWidth: "full"
  }),
  dateTime: buildFormatLongFn({
    formats: dateTimeFormats,
    defaultWidth: "full"
  })
};

// node_modules/date-fns/locale/en-US/_lib/formatRelative.js
var formatRelativeLocale = {
  lastWeek: "'last' eeee 'at' p",
  yesterday: "'yesterday at' p",
  today: "'today at' p",
  tomorrow: "'tomorrow at' p",
  nextWeek: "eeee 'at' p",
  other: "P"
}, formatRelative = (token, _date, _baseDate, _options) => formatRelativeLocale[token];

// node_modules/date-fns/locale/_lib/buildLocalizeFn.js
function buildLocalizeFn(args) {
  return (value, options2) => {
    let context = options2?.context ? String(options2.context) : "standalone", valuesArray;
    if (context === "formatting" && args.formattingValues) {
      let defaultWidth = args.defaultFormattingWidth || args.defaultWidth, width = options2?.width ? String(options2.width) : defaultWidth;
      valuesArray = args.formattingValues[width] || args.formattingValues[defaultWidth];
    } else {
      let defaultWidth = args.defaultWidth, width = options2?.width ? String(options2.width) : args.defaultWidth;
      valuesArray = args.values[width] || args.values[defaultWidth];
    }
    let index2 = args.argumentCallback ? args.argumentCallback(value) : value;
    return valuesArray[index2];
  };
}

// node_modules/date-fns/locale/en-US/_lib/localize.js
var eraValues = {
  narrow: ["B", "A"],
  abbreviated: ["BC", "AD"],
  wide: ["Before Christ", "Anno Domini"]
}, quarterValues = {
  narrow: ["1", "2", "3", "4"],
  abbreviated: ["Q1", "Q2", "Q3", "Q4"],
  wide: ["1st quarter", "2nd quarter", "3rd quarter", "4th quarter"]
}, monthValues = {
  narrow: ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"],
  abbreviated: [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec"
  ],
  wide: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
  ]
}, dayValues = {
  narrow: ["S", "M", "T", "W", "T", "F", "S"],
  short: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
  abbreviated: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
  wide: [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday"
  ]
}, dayPeriodValues = {
  narrow: {
    am: "a",
    pm: "p",
    midnight: "mi",
    noon: "n",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night"
  },
  abbreviated: {
    am: "AM",
    pm: "PM",
    midnight: "midnight",
    noon: "noon",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night"
  },
  wide: {
    am: "a.m.",
    pm: "p.m.",
    midnight: "midnight",
    noon: "noon",
    morning: "morning",
    afternoon: "afternoon",
    evening: "evening",
    night: "night"
  }
}, formattingDayPeriodValues = {
  narrow: {
    am: "a",
    pm: "p",
    midnight: "mi",
    noon: "n",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night"
  },
  abbreviated: {
    am: "AM",
    pm: "PM",
    midnight: "midnight",
    noon: "noon",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night"
  },
  wide: {
    am: "a.m.",
    pm: "p.m.",
    midnight: "midnight",
    noon: "noon",
    morning: "in the morning",
    afternoon: "in the afternoon",
    evening: "in the evening",
    night: "at night"
  }
}, ordinalNumber = (dirtyNumber, _options) => {
  let number = Number(dirtyNumber), rem100 = number % 100;
  if (rem100 > 20 || rem100 < 10)
    switch (rem100 % 10) {
      case 1:
        return number + "st";
      case 2:
        return number + "nd";
      case 3:
        return number + "rd";
    }
  return number + "th";
}, localize = {
  ordinalNumber,
  era: buildLocalizeFn({
    values: eraValues,
    defaultWidth: "wide"
  }),
  quarter: buildLocalizeFn({
    values: quarterValues,
    defaultWidth: "wide",
    argumentCallback: (quarter) => quarter - 1
  }),
  month: buildLocalizeFn({
    values: monthValues,
    defaultWidth: "wide"
  }),
  day: buildLocalizeFn({
    values: dayValues,
    defaultWidth: "wide"
  }),
  dayPeriod: buildLocalizeFn({
    values: dayPeriodValues,
    defaultWidth: "wide",
    formattingValues: formattingDayPeriodValues,
    defaultFormattingWidth: "wide"
  })
};

// node_modules/date-fns/locale/_lib/buildMatchFn.js
function buildMatchFn(args) {
  return (string, options2 = {}) => {
    let width = options2.width, matchPattern = width && args.matchPatterns[width] || args.matchPatterns[args.defaultMatchWidth], matchResult = string.match(matchPattern);
    if (!matchResult)
      return null;
    let matchedString = matchResult[0], parsePatterns = width && args.parsePatterns[width] || args.parsePatterns[args.defaultParseWidth], key = Array.isArray(parsePatterns) ? findIndex(parsePatterns, (pattern) => pattern.test(matchedString)) : (
      // [TODO] -- I challenge you to fix the type
      findKey(parsePatterns, (pattern) => pattern.test(matchedString))
    ), value;
    value = args.valueCallback ? args.valueCallback(key) : key, value = options2.valueCallback ? (
      // [TODO] -- I challenge you to fix the type
      options2.valueCallback(value)
    ) : value;
    let rest = string.slice(matchedString.length);
    return { value, rest };
  };
}
function findKey(object, predicate) {
  for (let key in object)
    if (Object.prototype.hasOwnProperty.call(object, key) && predicate(object[key]))
      return key;
}
function findIndex(array2, predicate) {
  for (let key = 0; key < array2.length; key++)
    if (predicate(array2[key]))
      return key;
}

// node_modules/date-fns/locale/_lib/buildMatchPatternFn.js
function buildMatchPatternFn(args) {
  return (string, options2 = {}) => {
    let matchResult = string.match(args.matchPattern);
    if (!matchResult) return null;
    let matchedString = matchResult[0], parseResult = string.match(args.parsePattern);
    if (!parseResult) return null;
    let value = args.valueCallback ? args.valueCallback(parseResult[0]) : parseResult[0];
    value = options2.valueCallback ? options2.valueCallback(value) : value;
    let rest = string.slice(matchedString.length);
    return { value, rest };
  };
}

// node_modules/date-fns/locale/en-US/_lib/match.js
var matchOrdinalNumberPattern = /^(\d+)(th|st|nd|rd)?/i, parseOrdinalNumberPattern = /\d+/i, matchEraPatterns = {
  narrow: /^(b|a)/i,
  abbreviated: /^(b\.?\s?c\.?|b\.?\s?c\.?\s?e\.?|a\.?\s?d\.?|c\.?\s?e\.?)/i,
  wide: /^(before christ|before common era|anno domini|common era)/i
}, parseEraPatterns = {
  any: [/^b/i, /^(a|c)/i]
}, matchQuarterPatterns = {
  narrow: /^[1234]/i,
  abbreviated: /^q[1234]/i,
  wide: /^[1234](th|st|nd|rd)? quarter/i
}, parseQuarterPatterns = {
  any: [/1/i, /2/i, /3/i, /4/i]
}, matchMonthPatterns = {
  narrow: /^[jfmasond]/i,
  abbreviated: /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i,
  wide: /^(january|february|march|april|may|june|july|august|september|october|november|december)/i
}, parseMonthPatterns = {
  narrow: [
    /^j/i,
    /^f/i,
    /^m/i,
    /^a/i,
    /^m/i,
    /^j/i,
    /^j/i,
    /^a/i,
    /^s/i,
    /^o/i,
    /^n/i,
    /^d/i
  ],
  any: [
    /^ja/i,
    /^f/i,
    /^mar/i,
    /^ap/i,
    /^may/i,
    /^jun/i,
    /^jul/i,
    /^au/i,
    /^s/i,
    /^o/i,
    /^n/i,
    /^d/i
  ]
}, matchDayPatterns = {
  narrow: /^[smtwf]/i,
  short: /^(su|mo|tu|we|th|fr|sa)/i,
  abbreviated: /^(sun|mon|tue|wed|thu|fri|sat)/i,
  wide: /^(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i
}, parseDayPatterns = {
  narrow: [/^s/i, /^m/i, /^t/i, /^w/i, /^t/i, /^f/i, /^s/i],
  any: [/^su/i, /^m/i, /^tu/i, /^w/i, /^th/i, /^f/i, /^sa/i]
}, matchDayPeriodPatterns = {
  narrow: /^(a|p|mi|n|(in the|at) (morning|afternoon|evening|night))/i,
  any: /^([ap]\.?\s?m\.?|midnight|noon|(in the|at) (morning|afternoon|evening|night))/i
}, parseDayPeriodPatterns = {
  any: {
    am: /^a/i,
    pm: /^p/i,
    midnight: /^mi/i,
    noon: /^no/i,
    morning: /morning/i,
    afternoon: /afternoon/i,
    evening: /evening/i,
    night: /night/i
  }
}, match = {
  ordinalNumber: buildMatchPatternFn({
    matchPattern: matchOrdinalNumberPattern,
    parsePattern: parseOrdinalNumberPattern,
    valueCallback: (value) => parseInt(value, 10)
  }),
  era: buildMatchFn({
    matchPatterns: matchEraPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseEraPatterns,
    defaultParseWidth: "any"
  }),
  quarter: buildMatchFn({
    matchPatterns: matchQuarterPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseQuarterPatterns,
    defaultParseWidth: "any",
    valueCallback: (index2) => index2 + 1
  }),
  month: buildMatchFn({
    matchPatterns: matchMonthPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseMonthPatterns,
    defaultParseWidth: "any"
  }),
  day: buildMatchFn({
    matchPatterns: matchDayPatterns,
    defaultMatchWidth: "wide",
    parsePatterns: parseDayPatterns,
    defaultParseWidth: "any"
  }),
  dayPeriod: buildMatchFn({
    matchPatterns: matchDayPeriodPatterns,
    defaultMatchWidth: "any",
    parsePatterns: parseDayPeriodPatterns,
    defaultParseWidth: "any"
  })
};

// node_modules/date-fns/locale/en-US.js
var enUS = {
  code: "en-US",
  formatDistance,
  formatLong,
  formatRelative,
  localize,
  match,
  options: {
    weekStartsOn: 0,
    firstWeekContainsDate: 1
  }
};

// node_modules/date-fns/getDayOfYear.js
function getDayOfYear(date, options2) {
  let _date = toDate(date, options2?.in);
  return differenceInCalendarDays(_date, startOfYear(_date)) + 1;
}

// node_modules/date-fns/getISOWeek.js
function getISOWeek(date, options2) {
  let _date = toDate(date, options2?.in), diff = +startOfISOWeek(_date) - +startOfISOWeekYear(_date);
  return Math.round(diff / millisecondsInWeek) + 1;
}

// node_modules/date-fns/getWeekYear.js
function getWeekYear(date, options2) {
  let _date = toDate(date, options2?.in), year = _date.getFullYear(), defaultOptions2 = getDefaultOptions(), firstWeekContainsDate = options2?.firstWeekContainsDate ?? options2?.locale?.options?.firstWeekContainsDate ?? defaultOptions2.firstWeekContainsDate ?? defaultOptions2.locale?.options?.firstWeekContainsDate ?? 1, firstWeekOfNextYear = constructFrom(options2?.in || date, 0);
  firstWeekOfNextYear.setFullYear(year + 1, 0, firstWeekContainsDate), firstWeekOfNextYear.setHours(0, 0, 0, 0);
  let startOfNextYear = startOfWeek(firstWeekOfNextYear, options2), firstWeekOfThisYear = constructFrom(options2?.in || date, 0);
  firstWeekOfThisYear.setFullYear(year, 0, firstWeekContainsDate), firstWeekOfThisYear.setHours(0, 0, 0, 0);
  let startOfThisYear = startOfWeek(firstWeekOfThisYear, options2);
  return +_date >= +startOfNextYear ? year + 1 : +_date >= +startOfThisYear ? year : year - 1;
}

// node_modules/date-fns/startOfWeekYear.js
function startOfWeekYear(date, options2) {
  let defaultOptions2 = getDefaultOptions(), firstWeekContainsDate = options2?.firstWeekContainsDate ?? options2?.locale?.options?.firstWeekContainsDate ?? defaultOptions2.firstWeekContainsDate ?? defaultOptions2.locale?.options?.firstWeekContainsDate ?? 1, year = getWeekYear(date, options2), firstWeek = constructFrom(options2?.in || date, 0);
  return firstWeek.setFullYear(year, 0, firstWeekContainsDate), firstWeek.setHours(0, 0, 0, 0), startOfWeek(firstWeek, options2);
}

// node_modules/date-fns/getWeek.js
function getWeek(date, options2) {
  let _date = toDate(date, options2?.in), diff = +startOfWeek(_date, options2) - +startOfWeekYear(_date, options2);
  return Math.round(diff / millisecondsInWeek) + 1;
}

// node_modules/date-fns/_lib/addLeadingZeros.js
function addLeadingZeros(number, targetLength) {
  let sign = number < 0 ? "-" : "", output = Math.abs(number).toString().padStart(targetLength, "0");
  return sign + output;
}

// node_modules/date-fns/_lib/format/lightFormatters.js
var lightFormatters = {
  // Year
  y(date, token) {
    let signedYear = date.getFullYear(), year = signedYear > 0 ? signedYear : 1 - signedYear;
    return addLeadingZeros(token === "yy" ? year % 100 : year, token.length);
  },
  // Month
  M(date, token) {
    let month = date.getMonth();
    return token === "M" ? String(month + 1) : addLeadingZeros(month + 1, 2);
  },
  // Day of the month
  d(date, token) {
    return addLeadingZeros(date.getDate(), token.length);
  },
  // AM or PM
  a(date, token) {
    let dayPeriodEnumValue = date.getHours() / 12 >= 1 ? "pm" : "am";
    switch (token) {
      case "a":
      case "aa":
        return dayPeriodEnumValue.toUpperCase();
      case "aaa":
        return dayPeriodEnumValue;
      case "aaaaa":
        return dayPeriodEnumValue[0];
      default:
        return dayPeriodEnumValue === "am" ? "a.m." : "p.m.";
    }
  },
  // Hour [1-12]
  h(date, token) {
    return addLeadingZeros(date.getHours() % 12 || 12, token.length);
  },
  // Hour [0-23]
  H(date, token) {
    return addLeadingZeros(date.getHours(), token.length);
  },
  // Minute
  m(date, token) {
    return addLeadingZeros(date.getMinutes(), token.length);
  },
  // Second
  s(date, token) {
    return addLeadingZeros(date.getSeconds(), token.length);
  },
  // Fraction of second
  S(date, token) {
    let numberOfDigits = token.length, milliseconds = date.getMilliseconds(), fractionalSeconds = Math.trunc(
      milliseconds * Math.pow(10, numberOfDigits - 3)
    );
    return addLeadingZeros(fractionalSeconds, token.length);
  }
};

// node_modules/date-fns/_lib/format/formatters.js
var dayPeriodEnum = {
  am: "am",
  pm: "pm",
  midnight: "midnight",
  noon: "noon",
  morning: "morning",
  afternoon: "afternoon",
  evening: "evening",
  night: "night"
}, formatters = {
  // Era
  G: function(date, token, localize3) {
    let era = date.getFullYear() > 0 ? 1 : 0;
    switch (token) {
      // AD, BC
      case "G":
      case "GG":
      case "GGG":
        return localize3.era(era, { width: "abbreviated" });
      // A, B
      case "GGGGG":
        return localize3.era(era, { width: "narrow" });
      default:
        return localize3.era(era, { width: "wide" });
    }
  },
  // Year
  y: function(date, token, localize3) {
    if (token === "yo") {
      let signedYear = date.getFullYear(), year = signedYear > 0 ? signedYear : 1 - signedYear;
      return localize3.ordinalNumber(year, { unit: "year" });
    }
    return lightFormatters.y(date, token);
  },
  // Local week-numbering year
  Y: function(date, token, localize3, options2) {
    let signedWeekYear = getWeekYear(date, options2), weekYear = signedWeekYear > 0 ? signedWeekYear : 1 - signedWeekYear;
    if (token === "YY") {
      let twoDigitYear = weekYear % 100;
      return addLeadingZeros(twoDigitYear, 2);
    }
    return token === "Yo" ? localize3.ordinalNumber(weekYear, { unit: "year" }) : addLeadingZeros(weekYear, token.length);
  },
  // ISO week-numbering year
  R: function(date, token) {
    let isoWeekYear = getISOWeekYear(date);
    return addLeadingZeros(isoWeekYear, token.length);
  },
  // Extended year. This is a single number designating the year of this calendar system.
  // The main difference between `y` and `u` localizers are B.C. years:
  // | Year | `y` | `u` |
  // |------|-----|-----|
  // | AC 1 |   1 |   1 |
  // | BC 1 |   1 |   0 |
  // | BC 2 |   2 |  -1 |
  // Also `yy` always returns the last two digits of a year,
  // while `uu` pads single digit years to 2 characters and returns other years unchanged.
  u: function(date, token) {
    let year = date.getFullYear();
    return addLeadingZeros(year, token.length);
  },
  // Quarter
  Q: function(date, token, localize3) {
    let quarter = Math.ceil((date.getMonth() + 1) / 3);
    switch (token) {
      // 1, 2, 3, 4
      case "Q":
        return String(quarter);
      // 01, 02, 03, 04
      case "QQ":
        return addLeadingZeros(quarter, 2);
      // 1st, 2nd, 3rd, 4th
      case "Qo":
        return localize3.ordinalNumber(quarter, { unit: "quarter" });
      // Q1, Q2, Q3, Q4
      case "QQQ":
        return localize3.quarter(quarter, {
          width: "abbreviated",
          context: "formatting"
        });
      // 1, 2, 3, 4 (narrow quarter; could be not numerical)
      case "QQQQQ":
        return localize3.quarter(quarter, {
          width: "narrow",
          context: "formatting"
        });
      default:
        return localize3.quarter(quarter, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Stand-alone quarter
  q: function(date, token, localize3) {
    let quarter = Math.ceil((date.getMonth() + 1) / 3);
    switch (token) {
      // 1, 2, 3, 4
      case "q":
        return String(quarter);
      // 01, 02, 03, 04
      case "qq":
        return addLeadingZeros(quarter, 2);
      // 1st, 2nd, 3rd, 4th
      case "qo":
        return localize3.ordinalNumber(quarter, { unit: "quarter" });
      // Q1, Q2, Q3, Q4
      case "qqq":
        return localize3.quarter(quarter, {
          width: "abbreviated",
          context: "standalone"
        });
      // 1, 2, 3, 4 (narrow quarter; could be not numerical)
      case "qqqqq":
        return localize3.quarter(quarter, {
          width: "narrow",
          context: "standalone"
        });
      default:
        return localize3.quarter(quarter, {
          width: "wide",
          context: "standalone"
        });
    }
  },
  // Month
  M: function(date, token, localize3) {
    let month = date.getMonth();
    switch (token) {
      case "M":
      case "MM":
        return lightFormatters.M(date, token);
      // 1st, 2nd, ..., 12th
      case "Mo":
        return localize3.ordinalNumber(month + 1, { unit: "month" });
      // Jan, Feb, ..., Dec
      case "MMM":
        return localize3.month(month, {
          width: "abbreviated",
          context: "formatting"
        });
      // J, F, ..., D
      case "MMMMM":
        return localize3.month(month, {
          width: "narrow",
          context: "formatting"
        });
      default:
        return localize3.month(month, { width: "wide", context: "formatting" });
    }
  },
  // Stand-alone month
  L: function(date, token, localize3) {
    let month = date.getMonth();
    switch (token) {
      // 1, 2, ..., 12
      case "L":
        return String(month + 1);
      // 01, 02, ..., 12
      case "LL":
        return addLeadingZeros(month + 1, 2);
      // 1st, 2nd, ..., 12th
      case "Lo":
        return localize3.ordinalNumber(month + 1, { unit: "month" });
      // Jan, Feb, ..., Dec
      case "LLL":
        return localize3.month(month, {
          width: "abbreviated",
          context: "standalone"
        });
      // J, F, ..., D
      case "LLLLL":
        return localize3.month(month, {
          width: "narrow",
          context: "standalone"
        });
      default:
        return localize3.month(month, { width: "wide", context: "standalone" });
    }
  },
  // Local week of year
  w: function(date, token, localize3, options2) {
    let week = getWeek(date, options2);
    return token === "wo" ? localize3.ordinalNumber(week, { unit: "week" }) : addLeadingZeros(week, token.length);
  },
  // ISO week of year
  I: function(date, token, localize3) {
    let isoWeek = getISOWeek(date);
    return token === "Io" ? localize3.ordinalNumber(isoWeek, { unit: "week" }) : addLeadingZeros(isoWeek, token.length);
  },
  // Day of the month
  d: function(date, token, localize3) {
    return token === "do" ? localize3.ordinalNumber(date.getDate(), { unit: "date" }) : lightFormatters.d(date, token);
  },
  // Day of year
  D: function(date, token, localize3) {
    let dayOfYear = getDayOfYear(date);
    return token === "Do" ? localize3.ordinalNumber(dayOfYear, { unit: "dayOfYear" }) : addLeadingZeros(dayOfYear, token.length);
  },
  // Day of week
  E: function(date, token, localize3) {
    let dayOfWeek = date.getDay();
    switch (token) {
      // Tue
      case "E":
      case "EE":
      case "EEE":
        return localize3.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting"
        });
      // T
      case "EEEEE":
        return localize3.day(dayOfWeek, {
          width: "narrow",
          context: "formatting"
        });
      // Tu
      case "EEEEEE":
        return localize3.day(dayOfWeek, {
          width: "short",
          context: "formatting"
        });
      default:
        return localize3.day(dayOfWeek, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Local day of week
  e: function(date, token, localize3, options2) {
    let dayOfWeek = date.getDay(), localDayOfWeek = (dayOfWeek - options2.weekStartsOn + 8) % 7 || 7;
    switch (token) {
      // Numerical value (Nth day of week with current locale or weekStartsOn)
      case "e":
        return String(localDayOfWeek);
      // Padded numerical value
      case "ee":
        return addLeadingZeros(localDayOfWeek, 2);
      // 1st, 2nd, ..., 7th
      case "eo":
        return localize3.ordinalNumber(localDayOfWeek, { unit: "day" });
      case "eee":
        return localize3.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting"
        });
      // T
      case "eeeee":
        return localize3.day(dayOfWeek, {
          width: "narrow",
          context: "formatting"
        });
      // Tu
      case "eeeeee":
        return localize3.day(dayOfWeek, {
          width: "short",
          context: "formatting"
        });
      default:
        return localize3.day(dayOfWeek, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Stand-alone local day of week
  c: function(date, token, localize3, options2) {
    let dayOfWeek = date.getDay(), localDayOfWeek = (dayOfWeek - options2.weekStartsOn + 8) % 7 || 7;
    switch (token) {
      // Numerical value (same as in `e`)
      case "c":
        return String(localDayOfWeek);
      // Padded numerical value
      case "cc":
        return addLeadingZeros(localDayOfWeek, token.length);
      // 1st, 2nd, ..., 7th
      case "co":
        return localize3.ordinalNumber(localDayOfWeek, { unit: "day" });
      case "ccc":
        return localize3.day(dayOfWeek, {
          width: "abbreviated",
          context: "standalone"
        });
      // T
      case "ccccc":
        return localize3.day(dayOfWeek, {
          width: "narrow",
          context: "standalone"
        });
      // Tu
      case "cccccc":
        return localize3.day(dayOfWeek, {
          width: "short",
          context: "standalone"
        });
      default:
        return localize3.day(dayOfWeek, {
          width: "wide",
          context: "standalone"
        });
    }
  },
  // ISO day of week
  i: function(date, token, localize3) {
    let dayOfWeek = date.getDay(), isoDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek;
    switch (token) {
      // 2
      case "i":
        return String(isoDayOfWeek);
      // 02
      case "ii":
        return addLeadingZeros(isoDayOfWeek, token.length);
      // 2nd
      case "io":
        return localize3.ordinalNumber(isoDayOfWeek, { unit: "day" });
      // Tue
      case "iii":
        return localize3.day(dayOfWeek, {
          width: "abbreviated",
          context: "formatting"
        });
      // T
      case "iiiii":
        return localize3.day(dayOfWeek, {
          width: "narrow",
          context: "formatting"
        });
      // Tu
      case "iiiiii":
        return localize3.day(dayOfWeek, {
          width: "short",
          context: "formatting"
        });
      default:
        return localize3.day(dayOfWeek, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // AM or PM
  a: function(date, token, localize3) {
    let dayPeriodEnumValue = date.getHours() / 12 >= 1 ? "pm" : "am";
    switch (token) {
      case "a":
      case "aa":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        });
      case "aaa":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        }).toLowerCase();
      case "aaaaa":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting"
        });
      default:
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // AM, PM, midnight, noon
  b: function(date, token, localize3) {
    let hours = date.getHours(), dayPeriodEnumValue;
    switch (hours === 12 ? dayPeriodEnumValue = dayPeriodEnum.noon : hours === 0 ? dayPeriodEnumValue = dayPeriodEnum.midnight : dayPeriodEnumValue = hours / 12 >= 1 ? "pm" : "am", token) {
      case "b":
      case "bb":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        });
      case "bbb":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        }).toLowerCase();
      case "bbbbb":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting"
        });
      default:
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // in the morning, in the afternoon, in the evening, at night
  B: function(date, token, localize3) {
    let hours = date.getHours(), dayPeriodEnumValue;
    switch (hours >= 17 ? dayPeriodEnumValue = dayPeriodEnum.evening : hours >= 12 ? dayPeriodEnumValue = dayPeriodEnum.afternoon : hours >= 4 ? dayPeriodEnumValue = dayPeriodEnum.morning : dayPeriodEnumValue = dayPeriodEnum.night, token) {
      case "B":
      case "BB":
      case "BBB":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "abbreviated",
          context: "formatting"
        });
      case "BBBBB":
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "narrow",
          context: "formatting"
        });
      default:
        return localize3.dayPeriod(dayPeriodEnumValue, {
          width: "wide",
          context: "formatting"
        });
    }
  },
  // Hour [1-12]
  h: function(date, token, localize3) {
    if (token === "ho") {
      let hours = date.getHours() % 12;
      return hours === 0 && (hours = 12), localize3.ordinalNumber(hours, { unit: "hour" });
    }
    return lightFormatters.h(date, token);
  },
  // Hour [0-23]
  H: function(date, token, localize3) {
    return token === "Ho" ? localize3.ordinalNumber(date.getHours(), { unit: "hour" }) : lightFormatters.H(date, token);
  },
  // Hour [0-11]
  K: function(date, token, localize3) {
    let hours = date.getHours() % 12;
    return token === "Ko" ? localize3.ordinalNumber(hours, { unit: "hour" }) : addLeadingZeros(hours, token.length);
  },
  // Hour [1-24]
  k: function(date, token, localize3) {
    let hours = date.getHours();
    return hours === 0 && (hours = 24), token === "ko" ? localize3.ordinalNumber(hours, { unit: "hour" }) : addLeadingZeros(hours, token.length);
  },
  // Minute
  m: function(date, token, localize3) {
    return token === "mo" ? localize3.ordinalNumber(date.getMinutes(), { unit: "minute" }) : lightFormatters.m(date, token);
  },
  // Second
  s: function(date, token, localize3) {
    return token === "so" ? localize3.ordinalNumber(date.getSeconds(), { unit: "second" }) : lightFormatters.s(date, token);
  },
  // Fraction of second
  S: function(date, token) {
    return lightFormatters.S(date, token);
  },
  // Timezone (ISO-8601. If offset is 0, output is always `'Z'`)
  X: function(date, token, _localize) {
    let timezoneOffset = date.getTimezoneOffset();
    if (timezoneOffset === 0)
      return "Z";
    switch (token) {
      // Hours and optional minutes
      case "X":
        return formatTimezoneWithOptionalMinutes(timezoneOffset);
      // Hours, minutes and optional seconds without `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `XX`
      case "XXXX":
      case "XX":
        return formatTimezone(timezoneOffset);
      // Hours and minutes with `:` delimiter
      default:
        return formatTimezone(timezoneOffset, ":");
    }
  },
  // Timezone (ISO-8601. If offset is 0, output is `'+00:00'` or equivalent)
  x: function(date, token, _localize) {
    let timezoneOffset = date.getTimezoneOffset();
    switch (token) {
      // Hours and optional minutes
      case "x":
        return formatTimezoneWithOptionalMinutes(timezoneOffset);
      // Hours, minutes and optional seconds without `:` delimiter
      // Note: neither ISO-8601 nor JavaScript supports seconds in timezone offsets
      // so this token always has the same output as `xx`
      case "xxxx":
      case "xx":
        return formatTimezone(timezoneOffset);
      // Hours and minutes with `:` delimiter
      default:
        return formatTimezone(timezoneOffset, ":");
    }
  },
  // Timezone (GMT)
  O: function(date, token, _localize) {
    let timezoneOffset = date.getTimezoneOffset();
    switch (token) {
      // Short
      case "O":
      case "OO":
      case "OOO":
        return "GMT" + formatTimezoneShort(timezoneOffset, ":");
      default:
        return "GMT" + formatTimezone(timezoneOffset, ":");
    }
  },
  // Timezone (specific non-location)
  z: function(date, token, _localize) {
    let timezoneOffset = date.getTimezoneOffset();
    switch (token) {
      // Short
      case "z":
      case "zz":
      case "zzz":
        return "GMT" + formatTimezoneShort(timezoneOffset, ":");
      default:
        return "GMT" + formatTimezone(timezoneOffset, ":");
    }
  },
  // Seconds timestamp
  t: function(date, token, _localize) {
    let timestamp = Math.trunc(+date / 1e3);
    return addLeadingZeros(timestamp, token.length);
  },
  // Milliseconds timestamp
  T: function(date, token, _localize) {
    return addLeadingZeros(+date, token.length);
  }
};
function formatTimezoneShort(offset4, delimiter = "") {
  let sign = offset4 > 0 ? "-" : "+", absOffset = Math.abs(offset4), hours = Math.trunc(absOffset / 60), minutes = absOffset % 60;
  return minutes === 0 ? sign + String(hours) : sign + String(hours) + delimiter + addLeadingZeros(minutes, 2);
}
function formatTimezoneWithOptionalMinutes(offset4, delimiter) {
  return offset4 % 60 === 0 ? (offset4 > 0 ? "-" : "+") + addLeadingZeros(Math.abs(offset4) / 60, 2) : formatTimezone(offset4, delimiter);
}
function formatTimezone(offset4, delimiter = "") {
  let sign = offset4 > 0 ? "-" : "+", absOffset = Math.abs(offset4), hours = addLeadingZeros(Math.trunc(absOffset / 60), 2), minutes = addLeadingZeros(absOffset % 60, 2);
  return sign + hours + delimiter + minutes;
}

// node_modules/date-fns/_lib/format/longFormatters.js
var dateLongFormatter = (pattern, formatLong3) => {
  switch (pattern) {
    case "P":
      return formatLong3.date({ width: "short" });
    case "PP":
      return formatLong3.date({ width: "medium" });
    case "PPP":
      return formatLong3.date({ width: "long" });
    default:
      return formatLong3.date({ width: "full" });
  }
}, timeLongFormatter = (pattern, formatLong3) => {
  switch (pattern) {
    case "p":
      return formatLong3.time({ width: "short" });
    case "pp":
      return formatLong3.time({ width: "medium" });
    case "ppp":
      return formatLong3.time({ width: "long" });
    default:
      return formatLong3.time({ width: "full" });
  }
}, dateTimeLongFormatter = (pattern, formatLong3) => {
  let matchResult = pattern.match(/(P+)(p+)?/) || [], datePattern = matchResult[1], timePattern = matchResult[2];
  if (!timePattern)
    return dateLongFormatter(pattern, formatLong3);
  let dateTimeFormat;
  switch (datePattern) {
    case "P":
      dateTimeFormat = formatLong3.dateTime({ width: "short" });
      break;
    case "PP":
      dateTimeFormat = formatLong3.dateTime({ width: "medium" });
      break;
    case "PPP":
      dateTimeFormat = formatLong3.dateTime({ width: "long" });
      break;
    default:
      dateTimeFormat = formatLong3.dateTime({ width: "full" });
      break;
  }
  return dateTimeFormat.replace("{{date}}", dateLongFormatter(datePattern, formatLong3)).replace("{{time}}", timeLongFormatter(timePattern, formatLong3));
}, longFormatters = {
  p: timeLongFormatter,
  P: dateTimeLongFormatter
};

// node_modules/date-fns/_lib/protectedTokens.js
var dayOfYearTokenRE = /^D+$/, weekYearTokenRE = /^Y+$/, throwTokens = ["D", "DD", "YY", "YYYY"];
function isProtectedDayOfYearToken(token) {
  return dayOfYearTokenRE.test(token);
}
function isProtectedWeekYearToken(token) {
  return weekYearTokenRE.test(token);
}
function warnOrThrowProtectedError(token, format2, input) {
  let _message = message(token, format2, input);
  if (console.warn(_message), throwTokens.includes(token)) throw new RangeError(_message);
}
function message(token, format2, input) {
  let subject = token[0] === "Y" ? "years" : "days of the month";
  return "Use `".concat(token.toLowerCase(), "` instead of `").concat(token, "` (in `").concat(format2, "`) for formatting ").concat(subject, " to the input `").concat(input, "`; see: https://github.com/date-fns/date-fns/blob/master/docs/unicodeTokens.md");
}

// node_modules/date-fns/format.js
var formattingTokensRegExp = /[yYQqMLwIdDecihHKkms]o|(\w)\1*|''|'(''|[^'])+('|$)|./g, longFormattingTokensRegExp = /P+p+|P+|p+|''|'(''|[^'])+('|$)|./g, escapedStringRegExp = /^'([^]*?)'?$/, doubleQuoteRegExp = /''/g, unescapedLatinCharacterRegExp = /[a-zA-Z]/;
function format(date, formatStr, options2) {
  let defaultOptions2 = getDefaultOptions(), locale = options2?.locale ?? defaultOptions2.locale ?? enUS, firstWeekContainsDate = options2?.firstWeekContainsDate ?? options2?.locale?.options?.firstWeekContainsDate ?? defaultOptions2.firstWeekContainsDate ?? defaultOptions2.locale?.options?.firstWeekContainsDate ?? 1, weekStartsOn = options2?.weekStartsOn ?? options2?.locale?.options?.weekStartsOn ?? defaultOptions2.weekStartsOn ?? defaultOptions2.locale?.options?.weekStartsOn ?? 0, originalDate = toDate(date, options2?.in);
  if (!isValid(originalDate))
    throw new RangeError("Invalid time value");
  let parts = formatStr.match(longFormattingTokensRegExp).map((substring) => {
    let firstCharacter = substring[0];
    if (firstCharacter === "p" || firstCharacter === "P") {
      let longFormatter = longFormatters[firstCharacter];
      return longFormatter(substring, locale.formatLong);
    }
    return substring;
  }).join("").match(formattingTokensRegExp).map((substring) => {
    if (substring === "''")
      return { isToken: !1, value: "'" };
    let firstCharacter = substring[0];
    if (firstCharacter === "'")
      return { isToken: !1, value: cleanEscapedString(substring) };
    if (formatters[firstCharacter])
      return { isToken: !0, value: substring };
    if (firstCharacter.match(unescapedLatinCharacterRegExp))
      throw new RangeError(
        "Format string contains an unescaped latin alphabet character `" + firstCharacter + "`"
      );
    return { isToken: !1, value: substring };
  });
  locale.localize.preprocessor && (parts = locale.localize.preprocessor(originalDate, parts));
  let formatterOptions = {
    firstWeekContainsDate,
    weekStartsOn,
    locale
  };
  return parts.map((part) => {
    if (!part.isToken) return part.value;
    let token = part.value;
    (!options2?.useAdditionalWeekYearTokens && isProtectedWeekYearToken(token) || !options2?.useAdditionalDayOfYearTokens && isProtectedDayOfYearToken(token)) && warnOrThrowProtectedError(token, formatStr, String(date));
    let formatter = formatters[token[0]];
    return formatter(originalDate, token, locale.localize, formatterOptions);
  }).join("");
}
function cleanEscapedString(input) {
  let matched = input.match(escapedStringRegExp);
  return matched ? matched[1].replace(doubleQuoteRegExp, "'") : input;
}

// node_modules/date-fns/getDaysInMonth.js
function getDaysInMonth(date, options2) {
  let _date = toDate(date, options2?.in), year = _date.getFullYear(), monthIndex = _date.getMonth(), lastDayOfMonth = constructFrom(_date, 0);
  return lastDayOfMonth.setFullYear(year, monthIndex + 1, 0), lastDayOfMonth.setHours(0, 0, 0, 0), lastDayOfMonth.getDate();
}

// node_modules/date-fns/getMonth.js
function getMonth(date, options2) {
  return toDate(date, options2?.in).getMonth();
}

// node_modules/date-fns/getYear.js
function getYear(date, options2) {
  return toDate(date, options2?.in).getFullYear();
}

// node_modules/date-fns/isAfter.js
function isAfter(date, dateToCompare) {
  return +toDate(date) > +toDate(dateToCompare);
}

// node_modules/date-fns/isBefore.js
function isBefore(date, dateToCompare) {
  return +toDate(date) < +toDate(dateToCompare);
}

// node_modules/date-fns/isSameWeek.js
function isSameWeek(laterDate, earlierDate, options2) {
  let [laterDate_, earlierDate_] = normalizeDates(
    options2?.in,
    laterDate,
    earlierDate
  );
  return +startOfWeek(laterDate_, options2) == +startOfWeek(earlierDate_, options2);
}

// node_modules/date-fns/isSameMonth.js
function isSameMonth(laterDate, earlierDate, options2) {
  let [laterDate_, earlierDate_] = normalizeDates(
    options2?.in,
    laterDate,
    earlierDate
  );
  return laterDate_.getFullYear() === earlierDate_.getFullYear() && laterDate_.getMonth() === earlierDate_.getMonth();
}

// node_modules/date-fns/isSameYear.js
function isSameYear(laterDate, earlierDate, options2) {
  let [laterDate_, earlierDate_] = normalizeDates(
    options2?.in,
    laterDate,
    earlierDate
  );
  return laterDate_.getFullYear() === earlierDate_.getFullYear();
}

// node_modules/date-fns/setMonth.js
function setMonth(date, month, options2) {
  let _date = toDate(date, options2?.in), year = _date.getFullYear(), day = _date.getDate(), midMonth = constructFrom(options2?.in || date, 0);
  midMonth.setFullYear(year, month, 15), midMonth.setHours(0, 0, 0, 0);
  let daysInMonth = getDaysInMonth(midMonth);
  return _date.setMonth(month, Math.min(day, daysInMonth)), _date;
}

// node_modules/date-fns/setYear.js
function setYear(date, year, options2) {
  let date_ = toDate(date, options2?.in);
  return isNaN(+date_) ? constructFrom(options2?.in || date, NaN) : (date_.setFullYear(year), date_);
}

// node_modules/react-day-picker/dist/esm/helpers/getBroadcastWeeksInMonth.js
function getBroadcastWeeksInMonth(month, dateLib) {
  let firstDayOfMonth = dateLib.startOfMonth(month), firstDayOfWeek = firstDayOfMonth.getDay() > 0 ? firstDayOfMonth.getDay() : 7, broadcastStartDate = dateLib.addDays(month, -firstDayOfWeek + 1), lastDateOfLastWeek = dateLib.addDays(broadcastStartDate, 34);
  return dateLib.getMonth(month) === dateLib.getMonth(lastDateOfLastWeek) ? 5 : 4;
}

// node_modules/react-day-picker/dist/esm/helpers/startOfBroadcastWeek.js
function startOfBroadcastWeek(date, dateLib) {
  let firstOfMonth = dateLib.startOfMonth(date), dayOfWeek = firstOfMonth.getDay();
  return dayOfWeek === 1 ? firstOfMonth : dayOfWeek === 0 ? dateLib.addDays(firstOfMonth, -6) : dateLib.addDays(firstOfMonth, -1 * (dayOfWeek - 1));
}

// node_modules/react-day-picker/dist/esm/helpers/endOfBroadcastWeek.js
function endOfBroadcastWeek(date, dateLib) {
  let startDate = startOfBroadcastWeek(date, dateLib), numberOfWeeks = getBroadcastWeeksInMonth(date, dateLib);
  return dateLib.addDays(startDate, numberOfWeeks * 7 - 1);
}

// node_modules/date-fns/locale/zh-CN/_lib/formatDistance.js
var formatDistanceLocale2 = {
  lessThanXSeconds: {
    one: "\u4E0D\u5230 1 \u79D2",
    other: "\u4E0D\u5230 {{count}} \u79D2"
  },
  xSeconds: {
    one: "1 \u79D2",
    other: "{{count}} \u79D2"
  },
  halfAMinute: "\u534A\u5206\u949F",
  lessThanXMinutes: {
    one: "\u4E0D\u5230 1 \u5206\u949F",
    other: "\u4E0D\u5230 {{count}} \u5206\u949F"
  },
  xMinutes: {
    one: "1 \u5206\u949F",
    other: "{{count}} \u5206\u949F"
  },
  xHours: {
    one: "1 \u5C0F\u65F6",
    other: "{{count}} \u5C0F\u65F6"
  },
  aboutXHours: {
    one: "\u5927\u7EA6 1 \u5C0F\u65F6",
    other: "\u5927\u7EA6 {{count}} \u5C0F\u65F6"
  },
  xDays: {
    one: "1 \u5929",
    other: "{{count}} \u5929"
  },
  aboutXWeeks: {
    one: "\u5927\u7EA6 1 \u4E2A\u661F\u671F",
    other: "\u5927\u7EA6 {{count}} \u4E2A\u661F\u671F"
  },
  xWeeks: {
    one: "1 \u4E2A\u661F\u671F",
    other: "{{count}} \u4E2A\u661F\u671F"
  },
  aboutXMonths: {
    one: "\u5927\u7EA6 1 \u4E2A\u6708",
    other: "\u5927\u7EA6 {{count}} \u4E2A\u6708"
  },
  xMonths: {
    one: "1 \u4E2A\u6708",
    other: "{{count}} \u4E2A\u6708"
  },
  aboutXYears: {
    one: "\u5927\u7EA6 1 \u5E74",
    other: "\u5927\u7EA6 {{count}} \u5E74"
  },
  xYears: {
    one: "1 \u5E74",
    other: "{{count}} \u5E74"
  },
  overXYears: {
    one: "\u8D85\u8FC7 1 \u5E74",
    other: "\u8D85\u8FC7 {{count}} \u5E74"
  },
  almostXYears: {
    one: "\u5C06\u8FD1 1 \u5E74",
    other: "\u5C06\u8FD1 {{count}} \u5E74"
  }
}, formatDistance2 = (token, count3, options2) => {
  let result, tokenValue = formatDistanceLocale2[token];
  return typeof tokenValue == "string" ? result = tokenValue : count3 === 1 ? result = tokenValue.one : result = tokenValue.other.replace("{{count}}", String(count3)), options2?.addSuffix ? options2.comparison && options2.comparison > 0 ? result + "\u5185" : result + "\u524D" : result;
};

// node_modules/date-fns/locale/zh-CN/_lib/formatLong.js
var dateFormats2 = {
  full: "y'\u5E74'M'\u6708'd'\u65E5' EEEE",
  long: "y'\u5E74'M'\u6708'd'\u65E5'",
  medium: "yyyy-MM-dd",
  short: "yy-MM-dd"
}, timeFormats2 = {
  full: "zzzz a h:mm:ss",
  long: "z a h:mm:ss",
  medium: "a h:mm:ss",
  short: "a h:mm"
}, dateTimeFormats2 = {
  full: "{{date}} {{time}}",
  long: "{{date}} {{time}}",
  medium: "{{date}} {{time}}",
  short: "{{date}} {{time}}"
}, formatLong2 = {
  date: buildFormatLongFn({
    formats: dateFormats2,
    defaultWidth: "full"
  }),
  time: buildFormatLongFn({
    formats: timeFormats2,
    defaultWidth: "full"
  }),
  dateTime: buildFormatLongFn({
    formats: dateTimeFormats2,
    defaultWidth: "full"
  })
};

// node_modules/date-fns/locale/zh-CN/_lib/formatRelative.js
function checkWeek(date, baseDate, options2) {
  let baseFormat = "eeee p";
  return isSameWeek(date, baseDate, options2) ? baseFormat : date.getTime() > baseDate.getTime() ? "'\u4E0B\u4E2A'" + baseFormat : "'\u4E0A\u4E2A'" + baseFormat;
}
var formatRelativeLocale2 = {
  lastWeek: checkWeek,
  // days before yesterday, maybe in this week or last week
  yesterday: "'\u6628\u5929' p",
  today: "'\u4ECA\u5929' p",
  tomorrow: "'\u660E\u5929' p",
  nextWeek: checkWeek,
  // days after tomorrow, maybe in this week or next week
  other: "PP p"
}, formatRelative2 = (token, date, baseDate, options2) => {
  let format2 = formatRelativeLocale2[token];
  return typeof format2 == "function" ? format2(date, baseDate, options2) : format2;
};

// node_modules/date-fns/locale/zh-CN/_lib/localize.js
var eraValues2 = {
  narrow: ["\u524D", "\u516C\u5143"],
  abbreviated: ["\u524D", "\u516C\u5143"],
  wide: ["\u516C\u5143\u524D", "\u516C\u5143"]
}, quarterValues2 = {
  narrow: ["1", "2", "3", "4"],
  abbreviated: ["\u7B2C\u4E00\u5B63", "\u7B2C\u4E8C\u5B63", "\u7B2C\u4E09\u5B63", "\u7B2C\u56DB\u5B63"],
  wide: ["\u7B2C\u4E00\u5B63\u5EA6", "\u7B2C\u4E8C\u5B63\u5EA6", "\u7B2C\u4E09\u5B63\u5EA6", "\u7B2C\u56DB\u5B63\u5EA6"]
}, monthValues2 = {
  narrow: [
    "\u4E00",
    "\u4E8C",
    "\u4E09",
    "\u56DB",
    "\u4E94",
    "\u516D",
    "\u4E03",
    "\u516B",
    "\u4E5D",
    "\u5341",
    "\u5341\u4E00",
    "\u5341\u4E8C"
  ],
  abbreviated: [
    "1\u6708",
    "2\u6708",
    "3\u6708",
    "4\u6708",
    "5\u6708",
    "6\u6708",
    "7\u6708",
    "8\u6708",
    "9\u6708",
    "10\u6708",
    "11\u6708",
    "12\u6708"
  ],
  wide: [
    "\u4E00\u6708",
    "\u4E8C\u6708",
    "\u4E09\u6708",
    "\u56DB\u6708",
    "\u4E94\u6708",
    "\u516D\u6708",
    "\u4E03\u6708",
    "\u516B\u6708",
    "\u4E5D\u6708",
    "\u5341\u6708",
    "\u5341\u4E00\u6708",
    "\u5341\u4E8C\u6708"
  ]
}, dayValues2 = {
  narrow: ["\u65E5", "\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D"],
  short: ["\u65E5", "\u4E00", "\u4E8C", "\u4E09", "\u56DB", "\u4E94", "\u516D"],
  abbreviated: ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"],
  wide: ["\u661F\u671F\u65E5", "\u661F\u671F\u4E00", "\u661F\u671F\u4E8C", "\u661F\u671F\u4E09", "\u661F\u671F\u56DB", "\u661F\u671F\u4E94", "\u661F\u671F\u516D"]
}, dayPeriodValues2 = {
  narrow: {
    am: "\u4E0A",
    pm: "\u4E0B",
    midnight: "\u51CC\u6668",
    noon: "\u5348",
    morning: "\u65E9",
    afternoon: "\u4E0B\u5348",
    evening: "\u665A",
    night: "\u591C"
  },
  abbreviated: {
    am: "\u4E0A\u5348",
    pm: "\u4E0B\u5348",
    midnight: "\u51CC\u6668",
    noon: "\u4E2D\u5348",
    morning: "\u65E9\u6668",
    afternoon: "\u4E2D\u5348",
    evening: "\u665A\u4E0A",
    night: "\u591C\u95F4"
  },
  wide: {
    am: "\u4E0A\u5348",
    pm: "\u4E0B\u5348",
    midnight: "\u51CC\u6668",
    noon: "\u4E2D\u5348",
    morning: "\u65E9\u6668",
    afternoon: "\u4E2D\u5348",
    evening: "\u665A\u4E0A",
    night: "\u591C\u95F4"
  }
}, formattingDayPeriodValues2 = {
  narrow: {
    am: "\u4E0A",
    pm: "\u4E0B",
    midnight: "\u51CC\u6668",
    noon: "\u5348",
    morning: "\u65E9",
    afternoon: "\u4E0B\u5348",
    evening: "\u665A",
    night: "\u591C"
  },
  abbreviated: {
    am: "\u4E0A\u5348",
    pm: "\u4E0B\u5348",
    midnight: "\u51CC\u6668",
    noon: "\u4E2D\u5348",
    morning: "\u65E9\u6668",
    afternoon: "\u4E2D\u5348",
    evening: "\u665A\u4E0A",
    night: "\u591C\u95F4"
  },
  wide: {
    am: "\u4E0A\u5348",
    pm: "\u4E0B\u5348",
    midnight: "\u51CC\u6668",
    noon: "\u4E2D\u5348",
    morning: "\u65E9\u6668",
    afternoon: "\u4E2D\u5348",
    evening: "\u665A\u4E0A",
    night: "\u591C\u95F4"
  }
}, ordinalNumber2 = (dirtyNumber, options2) => {
  let number = Number(dirtyNumber);
  switch (options2?.unit) {
    case "date":
      return number.toString() + "\u65E5";
    case "hour":
      return number.toString() + "\u65F6";
    case "minute":
      return number.toString() + "\u5206";
    case "second":
      return number.toString() + "\u79D2";
    default:
      return "\u7B2C " + number.toString();
  }
}, localize2 = {
  ordinalNumber: ordinalNumber2,
  era: buildLocalizeFn({
    values: eraValues2,
    defaultWidth: "wide"
  }),
  quarter: buildLocalizeFn({
    values: quarterValues2,
    defaultWidth: "wide",
    argumentCallback: (quarter) => quarter - 1
  }),
  month: buildLocalizeFn({
    values: monthValues2,
    defaultWidth: "wide"
  }),
  day: buildLocalizeFn({
    values: dayValues2,
    defaultWidth: "wide"
  }),
  dayPeriod: buildLocalizeFn({
    values: dayPeriodValues2,
    defaultWidth: "wide",
    formattingValues: formattingDayPeriodValues2,
    defaultFormattingWidth: "wide"
  })
};

// node_modules/date-fns/locale/zh-CN/_lib/match.js
var matchOrdinalNumberPattern2 = /^(第\s*)?\d+(日|时|分|秒)?/i, parseOrdinalNumberPattern2 = /\d+/i, matchEraPatterns2 = {
  narrow: /^(前)/i,
  abbreviated: /^(前)/i,
  wide: /^(公元前|公元)/i
}, parseEraPatterns2 = {
  any: [/^(前)/i, /^(公元)/i]
}, matchQuarterPatterns2 = {
  narrow: /^[1234]/i,
  abbreviated: /^第[一二三四]刻/i,
  wide: /^第[一二三四]刻钟/i
}, parseQuarterPatterns2 = {
  any: [/(1|一)/i, /(2|二)/i, /(3|三)/i, /(4|四)/i]
}, matchMonthPatterns2 = {
  narrow: /^(一|二|三|四|五|六|七|八|九|十[二一]?)/i,
  abbreviated: /^(一|二|三|四|五|六|七|八|九|十[二一]?|\d|1[0-2])月/i,
  wide: /^(一|二|三|四|五|六|七|八|九|十[二一]?)月/i
}, parseMonthPatterns2 = {
  narrow: [
    /^一/i,
    /^二/i,
    /^三/i,
    /^四/i,
    /^五/i,
    /^六/i,
    /^七/i,
    /^八/i,
    /^九/i,
    /^十(?!(一|二))/i,
    /^十一/i,
    /^十二/i
  ],
  any: [
    /^(一|1(?!\d))/i,
    /^(二|2)/i,
    /^(三|3)/i,
    /^(四|4)/i,
    /^(五|5)/i,
    /^(六|6)/i,
    /^(七|7)/i,
    /^(八|8)/i,
    /^(九|9)/i,
    /^(十(?!(一|二))|10)/i,
    /^(十一|11)/i,
    /^(十二|12)/i
  ]
}, matchDayPatterns2 = {
  narrow: /^[一二三四五六日]/i,
  short: /^[一二三四五六日]/i,
  abbreviated: /^周[一二三四五六日]/i,
  wide: /^星期[一二三四五六日]/i
}, parseDayPatterns2 = {
  any: [/日/i, /一/i, /二/i, /三/i, /四/i, /五/i, /六/i]
}, matchDayPeriodPatterns2 = {
  any: /^(上午?|下午?|午夜|[中正]午|早上?|下午|晚上?|凌晨|)/i
}, parseDayPeriodPatterns2 = {
  any: {
    am: /^上午?/i,
    pm: /^下午?/i,
    midnight: /^午夜/i,
    noon: /^[中正]午/i,
    morning: /^早上/i,
    afternoon: /^下午/i,
    evening: /^晚上?/i,
    night: /^凌晨/i
  }
}, match2 = {
  ordinalNumber: buildMatchPatternFn({
    matchPattern: matchOrdinalNumberPattern2,
    parsePattern: parseOrdinalNumberPattern2,
    valueCallback: (value) => parseInt(value, 10)
  }),
  era: buildMatchFn({
    matchPatterns: matchEraPatterns2,
    defaultMatchWidth: "wide",
    parsePatterns: parseEraPatterns2,
    defaultParseWidth: "any"
  }),
  quarter: buildMatchFn({
    matchPatterns: matchQuarterPatterns2,
    defaultMatchWidth: "wide",
    parsePatterns: parseQuarterPatterns2,
    defaultParseWidth: "any",
    valueCallback: (index2) => index2 + 1
  }),
  month: buildMatchFn({
    matchPatterns: matchMonthPatterns2,
    defaultMatchWidth: "wide",
    parsePatterns: parseMonthPatterns2,
    defaultParseWidth: "any"
  }),
  day: buildMatchFn({
    matchPatterns: matchDayPatterns2,
    defaultMatchWidth: "wide",
    parsePatterns: parseDayPatterns2,
    defaultParseWidth: "any"
  }),
  dayPeriod: buildMatchFn({
    matchPatterns: matchDayPeriodPatterns2,
    defaultMatchWidth: "any",
    parsePatterns: parseDayPeriodPatterns2,
    defaultParseWidth: "any"
  })
};

// node_modules/date-fns/locale/zh-CN.js
var zhCN = {
  code: "zh-CN",
  formatDistance: formatDistance2,
  formatLong: formatLong2,
  formatRelative: formatRelative2,
  localize: localize2,
  match: match2,
  options: {
    weekStartsOn: 1,
    firstWeekContainsDate: 4
  }
};

// node_modules/react-day-picker/dist/esm/locale/en-US.js
var enUS2 = {
  ...enUS,
  labels: {
    labelDayButton: (date, modifiers, options2, dateLib) => {
      let formatDate;
      dateLib && typeof dateLib.format == "function" ? formatDate = dateLib.format.bind(dateLib) : formatDate = (d, pattern) => format(d, pattern, { locale: enUS, ...options2 });
      let label = formatDate(date, "PPPP");
      return modifiers.today && (label = "Today, ".concat(label)), modifiers.selected && (label = "".concat(label, ", selected")), label;
    },
    labelMonthDropdown: "Choose the Month",
    labelNext: "Go to the Next Month",
    labelPrevious: "Go to the Previous Month",
    labelWeekNumber: (weekNumber) => "Week ".concat(weekNumber),
    labelYearDropdown: "Choose the Year",
    labelGrid: (date, options2, dateLib) => {
      let formatDate;
      return dateLib && typeof dateLib.format == "function" ? formatDate = dateLib.format.bind(dateLib) : formatDate = (d, pattern) => format(d, pattern, { locale: enUS, ...options2 }), formatDate(date, "LLLL yyyy");
    },
    labelGridcell: (date, modifiers, options2, dateLib) => {
      let formatDate;
      dateLib && typeof dateLib.format == "function" ? formatDate = dateLib.format.bind(dateLib) : formatDate = (d, pattern) => format(d, pattern, { locale: enUS, ...options2 });
      let label = formatDate(date, "PPPP");
      return modifiers?.today && (label = "Today, ".concat(label)), label;
    },
    labelNav: "Navigation bar",
    labelWeekNumberHeader: "Week Number",
    labelWeekday: (date, options2, dateLib) => {
      let formatDate;
      return dateLib && typeof dateLib.format == "function" ? formatDate = dateLib.format.bind(dateLib) : formatDate = (d, pattern) => format(d, pattern, { locale: enUS, ...options2 }), formatDate(date, "cccc");
    }
  }
};

// node_modules/react-day-picker/dist/esm/classes/DateLib.js
var DateLib = class _DateLib {
  /**
   * Creates an instance of `DateLib`.
   *
   * @param options Configuration options for the date library.
   * @param overrides Custom overrides for the date library functions.
   */
  constructor(options2, overrides) {
    this.Date = Date, this.today = () => this.overrides?.today ? this.overrides.today() : this.options.timeZone ? TZDate.tz(this.options.timeZone) : new this.Date(), this.newDate = (year, monthIndex, date) => this.overrides?.newDate ? this.overrides.newDate(year, monthIndex, date) : this.options.timeZone ? new TZDate(year, monthIndex, date, this.options.timeZone) : new Date(year, monthIndex, date), this.addDays = (date, amount) => this.overrides?.addDays ? this.overrides.addDays(date, amount) : addDays(date, amount), this.addMonths = (date, amount) => this.overrides?.addMonths ? this.overrides.addMonths(date, amount) : addMonths(date, amount), this.addWeeks = (date, amount) => this.overrides?.addWeeks ? this.overrides.addWeeks(date, amount) : addWeeks(date, amount), this.addYears = (date, amount) => this.overrides?.addYears ? this.overrides.addYears(date, amount) : addYears(date, amount), this.differenceInCalendarDays = (dateLeft, dateRight) => this.overrides?.differenceInCalendarDays ? this.overrides.differenceInCalendarDays(dateLeft, dateRight) : differenceInCalendarDays(dateLeft, dateRight), this.differenceInCalendarMonths = (dateLeft, dateRight) => this.overrides?.differenceInCalendarMonths ? this.overrides.differenceInCalendarMonths(dateLeft, dateRight) : differenceInCalendarMonths(dateLeft, dateRight), this.eachMonthOfInterval = (interval) => this.overrides?.eachMonthOfInterval ? this.overrides.eachMonthOfInterval(interval) : eachMonthOfInterval(interval), this.eachYearOfInterval = (interval) => {
      let years = this.overrides?.eachYearOfInterval ? this.overrides.eachYearOfInterval(interval) : eachYearOfInterval(interval), uniqueYears = new Set(years.map((d) => this.getYear(d)));
      if (uniqueYears.size === years.length)
        return years;
      let yearsArray = [];
      return uniqueYears.forEach((y) => {
        yearsArray.push(new Date(y, 0, 1));
      }), yearsArray;
    }, this.endOfBroadcastWeek = (date) => this.overrides?.endOfBroadcastWeek ? this.overrides.endOfBroadcastWeek(date) : endOfBroadcastWeek(date, this), this.endOfISOWeek = (date) => this.overrides?.endOfISOWeek ? this.overrides.endOfISOWeek(date) : endOfISOWeek(date), this.endOfMonth = (date) => this.overrides?.endOfMonth ? this.overrides.endOfMonth(date) : endOfMonth(date), this.endOfWeek = (date, options3) => this.overrides?.endOfWeek ? this.overrides.endOfWeek(date, options3) : endOfWeek(date, this.options), this.endOfYear = (date) => this.overrides?.endOfYear ? this.overrides.endOfYear(date) : endOfYear(date), this.format = (date, formatStr, _options) => {
      let formatted = this.overrides?.format ? this.overrides.format(date, formatStr, this.options) : format(date, formatStr, this.options);
      return this.options.numerals && this.options.numerals !== "latn" ? this.replaceDigits(formatted) : formatted;
    }, this.getISOWeek = (date) => this.overrides?.getISOWeek ? this.overrides.getISOWeek(date) : getISOWeek(date), this.getMonth = (date, _options) => this.overrides?.getMonth ? this.overrides.getMonth(date, this.options) : getMonth(date, this.options), this.getYear = (date, _options) => this.overrides?.getYear ? this.overrides.getYear(date, this.options) : getYear(date, this.options), this.getWeek = (date, _options) => this.overrides?.getWeek ? this.overrides.getWeek(date, this.options) : getWeek(date, this.options), this.isAfter = (date, dateToCompare) => this.overrides?.isAfter ? this.overrides.isAfter(date, dateToCompare) : isAfter(date, dateToCompare), this.isBefore = (date, dateToCompare) => this.overrides?.isBefore ? this.overrides.isBefore(date, dateToCompare) : isBefore(date, dateToCompare), this.isDate = (value) => this.overrides?.isDate ? this.overrides.isDate(value) : isDate(value), this.isSameDay = (dateLeft, dateRight) => this.overrides?.isSameDay ? this.overrides.isSameDay(dateLeft, dateRight) : isSameDay(dateLeft, dateRight), this.isSameMonth = (dateLeft, dateRight) => this.overrides?.isSameMonth ? this.overrides.isSameMonth(dateLeft, dateRight) : isSameMonth(dateLeft, dateRight), this.isSameYear = (dateLeft, dateRight) => this.overrides?.isSameYear ? this.overrides.isSameYear(dateLeft, dateRight) : isSameYear(dateLeft, dateRight), this.max = (dates) => this.overrides?.max ? this.overrides.max(dates) : max2(dates), this.min = (dates) => this.overrides?.min ? this.overrides.min(dates) : min2(dates), this.setMonth = (date, month) => this.overrides?.setMonth ? this.overrides.setMonth(date, month) : setMonth(date, month), this.setYear = (date, year) => this.overrides?.setYear ? this.overrides.setYear(date, year) : setYear(date, year), this.startOfBroadcastWeek = (date, _dateLib) => this.overrides?.startOfBroadcastWeek ? this.overrides.startOfBroadcastWeek(date, this) : startOfBroadcastWeek(date, this), this.startOfDay = (date) => this.overrides?.startOfDay ? this.overrides.startOfDay(date) : startOfDay(date), this.startOfISOWeek = (date) => this.overrides?.startOfISOWeek ? this.overrides.startOfISOWeek(date) : startOfISOWeek(date), this.startOfMonth = (date) => this.overrides?.startOfMonth ? this.overrides.startOfMonth(date) : startOfMonth(date), this.startOfWeek = (date, _options) => this.overrides?.startOfWeek ? this.overrides.startOfWeek(date, this.options) : startOfWeek(date, this.options), this.startOfYear = (date) => this.overrides?.startOfYear ? this.overrides.startOfYear(date) : startOfYear(date), this.options = { locale: enUS2, ...options2 }, this.overrides = overrides;
  }
  /**
   * Generates a mapping of Arabic digits (0-9) to the target numbering system
   * digits.
   *
   * @since 9.5.0
   * @returns A record mapping Arabic digits to the target numerals.
   */
  getDigitMap() {
    let { numerals = "latn" } = this.options, formatter = new Intl.NumberFormat("en-US", {
      numberingSystem: numerals
    }), digitMap = {};
    for (let i = 0; i < 10; i++)
      digitMap[i.toString()] = formatter.format(i);
    return digitMap;
  }
  /**
   * Replaces Arabic digits in a string with the target numbering system digits.
   *
   * @since 9.5.0
   * @param input The string containing Arabic digits.
   * @returns The string with digits replaced.
   */
  replaceDigits(input) {
    let digitMap = this.getDigitMap();
    return input.replace(/\d/g, (digit) => digitMap[digit] || digit);
  }
  /**
   * Formats a number using the configured numbering system.
   *
   * @since 9.5.0
   * @param value The number to format.
   * @returns The formatted number as a string.
   */
  formatNumber(value) {
    return this.replaceDigits(value.toString());
  }
  /**
   * Returns the preferred ordering for month and year labels for the current
   * locale.
   */
  getMonthYearOrder() {
    let code = this.options.locale?.code;
    return code && _DateLib.yearFirstLocales.has(code) ? "year-first" : "month-first";
  }
  /**
   * Formats the month/year pair respecting locale conventions.
   *
   * @since 9.11.0
   */
  formatMonthYear(date) {
    let { locale, timeZone, numerals } = this.options, localeCode = locale?.code;
    if (localeCode && _DateLib.yearFirstLocales.has(localeCode))
      try {
        return new Intl.DateTimeFormat(localeCode, {
          month: "long",
          year: "numeric",
          timeZone,
          numberingSystem: numerals
        }).format(date);
      } catch {
      }
    let pattern = this.getMonthYearOrder() === "year-first" ? "y LLLL" : "LLLL y";
    return this.format(date, pattern);
  }
};
DateLib.yearFirstLocales = /* @__PURE__ */ new Set([
  "eu",
  "hu",
  "ja",
  "ja-Hira",
  "ja-JP",
  "ko",
  "ko-KR",
  "lt",
  "lt-LT",
  "lv",
  "lv-LV",
  "mn",
  "mn-MN",
  "zh",
  "zh-CN",
  "zh-HK",
  "zh-TW"
]);
var defaultDateLib = new DateLib();

// node_modules/react-day-picker/dist/esm/classes/CalendarDay.js
var CalendarDay = class {
  constructor(date, displayMonth, dateLib = defaultDateLib) {
    this.date = date, this.displayMonth = displayMonth, this.outside = !!(displayMonth && !dateLib.isSameMonth(date, displayMonth)), this.dateLib = dateLib, this.isoDate = dateLib.format(date, "yyyy-MM-dd"), this.displayMonthId = dateLib.format(displayMonth, "yyyy-MM"), this.dateMonthId = dateLib.format(date, "yyyy-MM");
  }
  /**
   * Checks if this day is equal to another `CalendarDay`, considering both the
   * date and the displayed month.
   *
   * @param day The `CalendarDay` to compare with.
   * @returns `true` if the days are equal, otherwise `false`.
   */
  isEqualTo(day) {
    return this.dateLib.isSameDay(day.date, this.date) && this.dateLib.isSameMonth(day.displayMonth, this.displayMonth);
  }
};

// node_modules/react-day-picker/dist/esm/classes/CalendarMonth.js
var CalendarMonth = class {
  constructor(month, weeks) {
    this.date = month, this.weeks = weeks;
  }
};

// node_modules/react-day-picker/dist/esm/classes/CalendarWeek.js
var CalendarWeek = class {
  constructor(weekNumber, days) {
    this.days = days, this.weekNumber = weekNumber;
  }
};

// node_modules/react-day-picker/dist/esm/components/custom-components.js
var custom_components_exports = {};
__export(custom_components_exports, {
  Button: () => Button,
  CaptionLabel: () => CaptionLabel,
  Chevron: () => Chevron,
  Day: () => Day,
  DayButton: () => DayButton,
  Dropdown: () => Dropdown,
  DropdownNav: () => DropdownNav,
  Footer: () => Footer,
  Month: () => Month,
  MonthCaption: () => MonthCaption,
  MonthGrid: () => MonthGrid,
  Months: () => Months,
  MonthsDropdown: () => MonthsDropdown,
  Nav: () => Nav,
  NextMonthButton: () => NextMonthButton,
  Option: () => Option,
  PreviousMonthButton: () => PreviousMonthButton,
  Root: () => Root4,
  Select: () => Select2,
  Week: () => Week,
  WeekNumber: () => WeekNumber,
  WeekNumberHeader: () => WeekNumberHeader,
  Weekday: () => Weekday,
  Weekdays: () => Weekdays,
  Weeks: () => Weeks,
  YearsDropdown: () => YearsDropdown
});

// node_modules/react-day-picker/dist/esm/components/Button.js
var import_react3 = __toESM(require("react"), 1);
function Button(props) {
  return import_react3.default.createElement("button", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/CaptionLabel.js
var import_react4 = __toESM(require("react"), 1);
function CaptionLabel(props) {
  return import_react4.default.createElement("span", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Chevron.js
var import_react5 = __toESM(require("react"), 1);
function Chevron(props) {
  let { size: size4 = 24, orientation = "left", className } = props;
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: handled by the parent component
    import_react5.default.createElement(
      "svg",
      { className, width: size4, height: size4, viewBox: "0 0 24 24" },
      orientation === "up" && import_react5.default.createElement("polygon", { points: "6.77 17 12.5 11.43 18.24 17 20 15.28 12.5 8 5 15.28" }),
      orientation === "down" && import_react5.default.createElement("polygon", { points: "6.77 8 12.5 13.57 18.24 8 20 9.72 12.5 17 5 9.72" }),
      orientation === "left" && import_react5.default.createElement("polygon", { points: "16 18.112 9.81111111 12 16 5.87733333 14.0888889 4 6 12 14.0888889 20" }),
      orientation === "right" && import_react5.default.createElement("polygon", { points: "8 18.112 14.18888889 12 8 5.87733333 9.91111111 4 18 12 9.91111111 20" })
    )
  );
}

// node_modules/react-day-picker/dist/esm/components/Day.js
var import_react6 = __toESM(require("react"), 1);
function Day(props) {
  let { day, modifiers, ...tdProps } = props;
  return import_react6.default.createElement("td", { ...tdProps });
}

// node_modules/react-day-picker/dist/esm/components/DayButton.js
var import_react7 = __toESM(require("react"), 1);
function DayButton(props) {
  let { day, modifiers, ...buttonProps } = props, ref = import_react7.default.useRef(null);
  return import_react7.default.useEffect(() => {
    modifiers.focused && ref.current?.focus();
  }, [modifiers.focused]), import_react7.default.createElement("button", { ref, ...buttonProps });
}

// node_modules/react-day-picker/dist/esm/components/Dropdown.js
var import_react8 = __toESM(require("react"), 1);

// node_modules/react-day-picker/dist/esm/UI.js
var UI;
(function(UI2) {
  UI2.Root = "root", UI2.Chevron = "chevron", UI2.Day = "day", UI2.DayButton = "day_button", UI2.CaptionLabel = "caption_label", UI2.Dropdowns = "dropdowns", UI2.Dropdown = "dropdown", UI2.DropdownRoot = "dropdown_root", UI2.Footer = "footer", UI2.MonthGrid = "month_grid", UI2.MonthCaption = "month_caption", UI2.MonthsDropdown = "months_dropdown", UI2.Month = "month", UI2.Months = "months", UI2.Nav = "nav", UI2.NextMonthButton = "button_next", UI2.PreviousMonthButton = "button_previous", UI2.Week = "week", UI2.Weeks = "weeks", UI2.Weekday = "weekday", UI2.Weekdays = "weekdays", UI2.WeekNumber = "week_number", UI2.WeekNumberHeader = "week_number_header", UI2.YearsDropdown = "years_dropdown";
})(UI || (UI = {}));
var DayFlag;
(function(DayFlag2) {
  DayFlag2.disabled = "disabled", DayFlag2.hidden = "hidden", DayFlag2.outside = "outside", DayFlag2.focused = "focused", DayFlag2.today = "today";
})(DayFlag || (DayFlag = {}));
var SelectionState;
(function(SelectionState2) {
  SelectionState2.range_end = "range_end", SelectionState2.range_middle = "range_middle", SelectionState2.range_start = "range_start", SelectionState2.selected = "selected";
})(SelectionState || (SelectionState = {}));
var Animation;
(function(Animation2) {
  Animation2.weeks_before_enter = "weeks_before_enter", Animation2.weeks_before_exit = "weeks_before_exit", Animation2.weeks_after_enter = "weeks_after_enter", Animation2.weeks_after_exit = "weeks_after_exit", Animation2.caption_after_enter = "caption_after_enter", Animation2.caption_after_exit = "caption_after_exit", Animation2.caption_before_enter = "caption_before_enter", Animation2.caption_before_exit = "caption_before_exit";
})(Animation || (Animation = {}));

// node_modules/react-day-picker/dist/esm/components/Dropdown.js
function Dropdown(props) {
  let { options: options2, className, components, classNames, ...selectProps } = props, cssClassSelect = [classNames[UI.Dropdown], className].join(" "), selectedOption = options2?.find(({ value }) => value === selectProps.value);
  return import_react8.default.createElement(
    "span",
    { "data-disabled": selectProps.disabled, className: classNames[UI.DropdownRoot] },
    import_react8.default.createElement(components.Select, { className: cssClassSelect, ...selectProps }, options2?.map(({ value, label, disabled }) => import_react8.default.createElement(components.Option, { key: value, value, disabled }, label))),
    import_react8.default.createElement(
      "span",
      { className: classNames[UI.CaptionLabel], "aria-hidden": !0 },
      selectedOption?.label,
      import_react8.default.createElement(components.Chevron, { orientation: "down", size: 18, className: classNames[UI.Chevron] })
    )
  );
}

// node_modules/react-day-picker/dist/esm/components/DropdownNav.js
var import_react9 = __toESM(require("react"), 1);
function DropdownNav(props) {
  return import_react9.default.createElement("div", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Footer.js
var import_react10 = __toESM(require("react"), 1);
function Footer(props) {
  return import_react10.default.createElement("div", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Month.js
var import_react11 = __toESM(require("react"), 1);
function Month(props) {
  let { calendarMonth, displayIndex, ...divProps } = props;
  return import_react11.default.createElement("div", { ...divProps }, props.children);
}

// node_modules/react-day-picker/dist/esm/components/MonthCaption.js
var import_react12 = __toESM(require("react"), 1);
function MonthCaption(props) {
  let { calendarMonth, displayIndex, ...divProps } = props;
  return import_react12.default.createElement("div", { ...divProps });
}

// node_modules/react-day-picker/dist/esm/components/MonthGrid.js
var import_react13 = __toESM(require("react"), 1);
function MonthGrid(props) {
  return import_react13.default.createElement("table", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Months.js
var import_react14 = __toESM(require("react"), 1);
function Months(props) {
  return import_react14.default.createElement("div", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/MonthsDropdown.js
var import_react16 = __toESM(require("react"), 1);

// node_modules/react-day-picker/dist/esm/useDayPicker.js
var import_react15 = require("react"), dayPickerContext = (0, import_react15.createContext)(void 0);
function useDayPicker() {
  let context = (0, import_react15.useContext)(dayPickerContext);
  if (context === void 0)
    throw new Error("useDayPicker() must be used within a custom component.");
  return context;
}

// node_modules/react-day-picker/dist/esm/components/MonthsDropdown.js
function MonthsDropdown(props) {
  let { components } = useDayPicker();
  return import_react16.default.createElement(components.Dropdown, { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Nav.js
var import_react17 = __toESM(require("react"), 1);
function Nav(props) {
  let { onPreviousClick, onNextClick, previousMonth, nextMonth, ...navProps } = props, { components, classNames, labels: { labelPrevious: labelPrevious2, labelNext: labelNext2 } } = useDayPicker(), handleNextClick = (0, import_react17.useCallback)((e) => {
    nextMonth && onNextClick?.(e);
  }, [nextMonth, onNextClick]), handlePreviousClick = (0, import_react17.useCallback)((e) => {
    previousMonth && onPreviousClick?.(e);
  }, [previousMonth, onPreviousClick]);
  return import_react17.default.createElement(
    "nav",
    { ...navProps },
    import_react17.default.createElement(
      components.PreviousMonthButton,
      { type: "button", className: classNames[UI.PreviousMonthButton], tabIndex: previousMonth ? void 0 : -1, "aria-disabled": previousMonth ? void 0 : !0, "aria-label": labelPrevious2(previousMonth), onClick: handlePreviousClick },
      import_react17.default.createElement(components.Chevron, { disabled: previousMonth ? void 0 : !0, className: classNames[UI.Chevron], orientation: "left" })
    ),
    import_react17.default.createElement(
      components.NextMonthButton,
      { type: "button", className: classNames[UI.NextMonthButton], tabIndex: nextMonth ? void 0 : -1, "aria-disabled": nextMonth ? void 0 : !0, "aria-label": labelNext2(nextMonth), onClick: handleNextClick },
      import_react17.default.createElement(components.Chevron, { disabled: nextMonth ? void 0 : !0, orientation: "right", className: classNames[UI.Chevron] })
    )
  );
}

// node_modules/react-day-picker/dist/esm/components/NextMonthButton.js
var import_react18 = __toESM(require("react"), 1);
function NextMonthButton(props) {
  let { components } = useDayPicker();
  return import_react18.default.createElement(components.Button, { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Option.js
var import_react19 = __toESM(require("react"), 1);
function Option(props) {
  return import_react19.default.createElement("option", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/PreviousMonthButton.js
var import_react20 = __toESM(require("react"), 1);
function PreviousMonthButton(props) {
  let { components } = useDayPicker();
  return import_react20.default.createElement(components.Button, { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Root.js
var import_react21 = __toESM(require("react"), 1);
function Root4(props) {
  let { rootRef, ...rest } = props;
  return import_react21.default.createElement("div", { ...rest, ref: rootRef });
}

// packages/dsh-health/dsh/day-picker-select.js
var React56 = __toESM(require("react"));

// packages/dsh-health/dsh/select.js
var React55 = __toESM(require("react"), 1);

// packages/dsh-health/dsh/icons.js
var React54 = __toESM(require("react"), 1);

// node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
var import_react22 = require("react"), defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none"
}, HugeiconsIcon = (0, import_react22.forwardRef)(({ color = "currentColor", size: size4 = 24, strokeWidth, absoluteStrokeWidth = !1, className = "", altIcon, showAlt = !1, icon, primaryColor, secondaryColor, disableSecondaryOpacity = !1, ...rest }, ref) => {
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
    return (0, import_react22.createElement)(tag, {
      ...attrs,
      ...strokeProps,
      ...fillProps,
      opacity: pathOpacity,
      key: attrs.key
    });
  });
  return (0, import_react22.createElement)("svg", elementProps, svgChildren);
});
HugeiconsIcon.displayName = "HugeiconsIcon";

// node_modules/@hugeicons/core-free-icons/dist/esm/BackMuscleBodyIcon.js
var BackMuscleBodyIcon = [
  ["path", { d: "M15.5 10C14.6716 10 14 9.32843 14 8.5M8.5 10C9.32843 10 10 9.32843 10 8.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M14 2V2.64298C14 3.22979 14 3.52319 14.0654 3.77255C14.223 4.37391 14.6513 4.86778 15.2244 5.10888C15.462 5.20885 15.7524 5.25035 16.3333 5.33333C17.4952 5.49931 18.0761 5.5823 18.5513 5.78224C19.6973 6.26445 20.554 7.25217 20.8693 8.4549C21 8.95361 21 9.54043 21 10.714V22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M10 2V2.64298C10 3.22979 10 3.52319 9.93463 3.77255C9.77699 4.37391 9.34867 4.86778 8.77564 5.10888C8.53804 5.20885 8.24758 5.25035 7.66667 5.33333C6.50484 5.49931 5.92393 5.5823 5.44871 5.78224C4.30266 6.26445 3.44601 7.25217 3.13073 8.4549C3 8.95361 3 9.54043 3 10.714V22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M12 13V22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M18 11.5C18 11.5 17.4549 14.3636 17.503 17.2273C17.535 19.1271 18 22 18 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M6 11.5C6 11.5 6.54513 14.3636 6.49699 17.2273C6.46505 19.1271 6 22 6 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "5" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/BodyArmorIcon.js
var BodyArmorIcon = [
  ["path", { d: "M13.5042 2.63763L13.2523 2.84528C12.6518 3.34018 12.3516 3.58763 12 3.58763C11.6484 3.58763 11.3482 3.34018 10.7477 2.84528L10.4958 2.63763C10.0093 2.23667 9.76608 2.03618 9.4745 2.00436C9.18293 1.97253 8.90431 2.11606 8.34708 2.40311L8.04374 2.55937C7.76658 2.70214 7.62799 2.77353 7.55282 2.91883C7.47764 3.06412 7.49496 3.20316 7.52961 3.48123C7.80639 5.70292 9.49137 7.79731 11.6105 8.4264C11.7758 8.47547 11.8585 8.5 12 8.5C12.1415 8.5 12.2242 8.47547 12.3895 8.4264C14.5086 7.79731 16.1936 5.70292 16.4704 3.48123C16.505 3.20316 16.5224 3.06412 16.4472 2.91883C16.372 2.77353 16.2334 2.70214 15.9563 2.55937L15.6529 2.40311C15.0957 2.11606 14.8171 1.97253 14.5255 2.00436C14.2339 2.03618 13.9907 2.23667 13.5042 2.63763Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M7.47845 4C5.39181 4.40673 3.99587 5.15004 2.71906 6.22994C2.34598 6.54548 2.15944 6.70325 2.07149 6.95405C1.78191 7.77982 2.41507 10.6215 3.1969 10.9489C3.68378 11.1528 4.36534 10.7348 5.72847 9.89886C6.96545 9.14023 8.48273 8.35455 10 7.93205", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M16.5215 4C18.6082 4.40673 20.0041 5.15004 21.2809 6.22994C21.654 6.54548 21.8406 6.70325 21.9285 6.95405C22.2181 7.77982 21.5849 10.6215 20.8031 10.9489C20.3162 11.1528 19.6347 10.7348 18.2715 9.89886C17.0345 9.14023 15.5173 8.35455 14 7.93205", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M18 10L17.3954 15.4417C17.2073 17.1343 17.1133 17.9805 16.5438 18.4903C15.9742 19 15.1228 19 13.4198 19H10.5802C8.87723 19 8.02576 19 7.45624 18.4903C6.88672 17.9805 6.79269 17.1343 6.60464 15.4417L6 10", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M15.3851 19H8.61489C8.36045 19 8.23323 19 8.11238 19.0141C7.67638 19.065 7.26868 19.2517 6.94957 19.5465C6.86112 19.6282 6.77968 19.7238 6.61679 19.9149C6.29629 20.2908 6.13605 20.4788 6.07619 20.6222C5.85054 21.1628 6.14463 21.7765 6.7139 21.9532C6.8649 22 7.11522 22 7.61584 22H16.3842C16.8848 22 17.1351 22 17.2861 21.9532C17.8554 21.7765 18.1495 21.1628 17.9238 20.6222C17.864 20.4788 17.7037 20.2908 17.3832 19.9149C17.2203 19.7238 17.1389 19.6282 17.0504 19.5465C16.7313 19.2517 16.3236 19.065 15.8876 19.0141C15.7668 19 15.6396 19 15.3851 19Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/BodyPartLegIcon.js
var BodyPartLegIcon = [
  ["path", { d: "M5.00183 2C7.69316 2.31359 13.8994 3.89572 16.6428 7.74552C16.9785 8.21643 17.3319 8.54976 17.9113 8.69637C18.6361 8.87638 19.2359 9.36245 19.4537 10.0961C19.6856 10.8944 20.1138 11.7364 19.9778 12.5901C19.9257 12.9169 19.7657 13.218 19.4457 13.82L15.0988 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M4.00183 12C5.00183 13.7264 8.16622 14.5959 12.0018 13.7264C11.4156 14.0677 10.4146 14.6835 9.31712 15.9511C8.75814 16.5968 8.51959 17.4954 8.48067 18.4026C8.42865 19.615 8.24879 20.9338 7.62683 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M5.00183 7C5.00183 7 6.9608 7.28919 8.50183 8.5C9.50183 9.28571 11.4185 9.80952 12.0018 10", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/BodyPartMuscleIcon.js
var BodyPartMuscleIcon = [
  ["path", { d: "M2.01792 20.3051C3.14656 21.9196 8.05942 23.1871 10.3797 20.1645C12.8894 21.3649 17.0289 20.9928 20.3991 19.1134C20.8678 18.8521 21.3112 18.5222 21.5827 18.0593C22.1957 17.0143 22.2102 15.5644 21.0919 13.4251C19.2274 8.77072 15.874 4.68513 14.5201 3.04212C14.2421 2.78865 12.4687 2.42868 11.3872 2.08279C10.9095 1.93477 10.02 1.83664 8.95612 3.23862C8.45176 3.90329 6.16059 5.5357 9.06767 6.63346C9.51805 6.74806 9.84912 6.95939 11.9038 6.58404C12.1714 6.53761 12.8395 6.58404 13.3103 7.41041L14.2936 8.81662C14.3851 8.94752 14.4445 9.09813 14.4627 9.25682C14.635 10.7557 14.6294 12.6323 15.4651 13.5826C14.1743 12.6492 10.8011 11.5406 8.2595 14.6951M2.00189 12.94C3.21009 11.791 6.71197 9.97592 10.4179 12.5216", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/BodyPartSixPackIcon.js
var BodyPartSixPackIcon = [
  ["path", { d: "M22 4V4.58579C22 4.7544 22 4.83871 21.9956 4.91994C21.9585 5.60243 21.6896 6.25181 21.2332 6.7606C21.1788 6.82116 21.1192 6.88077 21 7C20.8808 7.11923 20.8212 7.17884 20.7606 7.23317C20.2518 7.68957 19.6024 7.95855 18.9199 7.99559C18.8387 8 18.7544 8 18.5858 8H16.4142C16.2456 8 16.1613 8 16.0801 7.99559C15.3976 7.95855 14.7482 7.68957 14.2394 7.23317C14.1788 7.17884 14.1192 7.11923 14 7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M20.5 7.5L20 10L19.3078 12.4227C19.1036 13.1374 19 13.8771 19 14.6204V14.9315C19 15.31 19.0269 15.6881 19.0804 16.0628L19.5 20", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M3.5 7.5L4 10L4.69219 12.4227C4.8964 13.1374 5 13.8771 5 14.6204V14.9315C5 15.31 4.97313 15.6881 4.9196 16.0628L4.5 20", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M2 4V4.58579C2 4.7544 2 4.83871 2.00441 4.91994C2.04145 5.60243 2.31043 6.25181 2.76683 6.7606C2.82116 6.82116 2.88077 6.88077 3 7C3.11923 7.11923 3.17884 7.17884 3.2394 7.23317C3.74819 7.68957 4.39757 7.95855 5.08006 7.99559C5.16129 8 5.2456 8 5.41421 8H7.58579C7.7544 8 7.83871 8 7.91994 7.99559C8.60243 7.95855 9.25181 7.68957 9.7606 7.23317C9.82116 7.17884 9.88077 7.11923 10 7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M15 13H14C12.8954 13 12 12.1046 12 11C12 12.1046 11.1046 13 10 13H9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M15 18H14C12.8954 18 12 17.1046 12 16C12 17.1046 11.1046 18 10 18H9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "5" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/HelpCircleIcon.js
var HelpCircleIcon = [
  ["circle", { cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M9.5 9.5C9.5 8.11929 10.6193 7 12 7C13.3807 7 14.5 8.11929 14.5 9.5C14.5 10.3569 14.0689 11.1131 13.4117 11.5636C12.7283 12.0319 12 12.6716 12 13.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ShoulderIcon.js
var ShoulderIcon = [
  ["path", { d: "M17 7L19 7.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 17.5C8 17.5 5 16 5 12.5C5 9 7.5 7.5 12 6C15 5 17 4 17 2", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M5.99973 16C5.99973 16 5.5 17.3846 5.5 19.2308C5.5 20.6154 5.99973 22 5.99973 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M12 15L12.8125 16.2188C13.5544 17.3316 14.8033 18 16.1407 18H19", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M18 15V15.01", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M13 16.5L13 22", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "5" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/WorkoutRunIcon.js
var WorkoutRunIcon = [
  ["path", { d: "M17 4.5C17 5.32843 16.3284 6 15.5 6C14.6716 6 14 5.32843 14 4.5C14 3.67157 14.6716 3 15.5 3C16.3284 3 17 3.67157 17 4.5Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15 21.0008L14.3359 18.3848C14.1161 17.5191 13.6615 16.7284 13.0207 16.0974L11.5 14.5998M6 11.1534C7 9.18366 8.53767 8.0423 12 8.00136M12 8.00136C12.2186 7.99877 12.5444 7.99799 12.8698 7.99805C13.3747 7.99813 13.6271 7.99818 13.8282 8.09214C14.0293 8.18609 14.2356 8.43256 14.6482 8.92548C14.7664 9.06672 14.8878 9.19326 15 9.27743M12 8.00136L10.7309 9.95956C10.0332 11.0362 9.68429 11.5745 9.67069 12.1397C9.66463 12.3914 9.70617 12.642 9.79313 12.8784C9.98834 13.409 10.4922 13.8059 11.5 14.5998M15 9.27743C16.1547 10.1433 17.9627 10.4921 20 8.19913M15 9.27743L11.5 14.5998", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M4 17.7303L4.67822 17.8916C6.40663 18.3028 8.20324 17.5164 9 16", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// packages/dsh-health/dsh/icons.js
var h = React54.createElement, PART_ICONS = { \u80F8: BodyArmorIcon, \u80A9: ShoulderIcon, \u80CC: BackMuscleBodyIcon, \u81C2: BodyPartMuscleIcon, \u817F: BodyPartLegIcon, \u6838\u5FC3: BodyPartSixPackIcon, \u6709\u6C27: WorkoutRunIcon };
function BodyPartIcon({ part, size: size4 = 20 }) {
  return PART_ICONS[part] ? h(HugeiconsIcon, { icon: PART_ICONS[part], size: size4, strokeWidth: 1.7, "aria-hidden": !0 }) : null;
}
function Icon({ name = "right" }) {
  return h("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": !0 }, h("path", { d: { left: "m14 6-6 6 6 6", right: "m10 6 6 6-6 6", down: "m6 9 6 6 6-6", up: "m6 15 6-6 6 6", close: "m6 6 12 12M6 18 18 6", calendar: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z" }[name] }));
}

// packages/dsh-health/dsh/select.js
var h2 = React55.createElement;
function HealthSelect({ value, onValueChange, options: options2, label, placeholder = "\u8BF7\u9009\u62E9", disabled = !1 }) {
  return h2("div", { className: "dshp-health-select" }, h2(
    dist_exports3.Root,
    { value, onValueChange, disabled },
    h2(dist_exports3.Trigger, { className: "dshp-health-select-trigger", "aria-label": label }, h2(dist_exports3.Value, { placeholder }), h2(dist_exports3.Icon, { className: "dshp-health-select-icon" }, h2(Icon, { name: "down" }))),
    h2(dist_exports3.Portal, null, h2(
      dist_exports3.Content,
      { className: "dshp-health-select-content", position: "popper", sideOffset: 0, collisionPadding: 12 },
      h2(dist_exports3.Viewport, null, options2.map((option) => h2(
        dist_exports3.Item,
        { key: option.value, value: option.value, className: "dshp-health-select-item", disabled: option.disabled },
        h2(dist_exports3.ItemText, null, option.label),
        h2(dist_exports3.ItemIndicator, { className: "dshp-health-select-check" }, "\u2713")
      )))
    ))
  ));
}

// packages/dsh-health/dsh/day-picker-select.js
function Select2({ children, value, onChange, disabled, "aria-label": label }) {
  let options2 = React56.Children.toArray(children).map((child) => ({ value: String(child.props.value), label: child.props.children, disabled: child.props.disabled }));
  return React56.createElement(HealthSelect, { value: String(value), onValueChange: (next) => onChange?.({ target: { value: next } }), disabled, label, options: options2 });
}

// node_modules/react-day-picker/dist/esm/components/Week.js
var import_react24 = __toESM(require("react"), 1);
function Week(props) {
  let { week, ...trProps } = props;
  return import_react24.default.createElement("tr", { ...trProps });
}

// node_modules/react-day-picker/dist/esm/components/Weekday.js
var import_react25 = __toESM(require("react"), 1);
function Weekday(props) {
  return import_react25.default.createElement("th", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Weekdays.js
var import_react26 = __toESM(require("react"), 1);
function Weekdays(props) {
  return import_react26.default.createElement(
    "thead",
    { "aria-hidden": !0 },
    import_react26.default.createElement("tr", { ...props })
  );
}

// node_modules/react-day-picker/dist/esm/components/WeekNumber.js
var import_react27 = __toESM(require("react"), 1);
function WeekNumber(props) {
  let { week, ...thProps } = props;
  return import_react27.default.createElement("th", { ...thProps });
}

// node_modules/react-day-picker/dist/esm/components/WeekNumberHeader.js
var import_react28 = __toESM(require("react"), 1);
function WeekNumberHeader(props) {
  return import_react28.default.createElement("th", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/Weeks.js
var import_react29 = __toESM(require("react"), 1);
function Weeks(props) {
  return import_react29.default.createElement("tbody", { ...props });
}

// node_modules/react-day-picker/dist/esm/components/YearsDropdown.js
var import_react30 = __toESM(require("react"), 1);
function YearsDropdown(props) {
  let { components } = useDayPicker();
  return import_react30.default.createElement(components.Dropdown, { ...props });
}

// node_modules/react-day-picker/dist/esm/DayPicker.js
var import_react35 = __toESM(require("react"), 1);

// node_modules/react-day-picker/dist/esm/utils/rangeIncludesDate.js
function rangeIncludesDate(range, date, excludeEnds = !1, dateLib = defaultDateLib) {
  let { from, to } = range, { differenceInCalendarDays: differenceInCalendarDays2, isSameDay: isSameDay2 } = dateLib;
  return from && to ? (differenceInCalendarDays2(to, from) < 0 && ([from, to] = [to, from]), differenceInCalendarDays2(date, from) >= (excludeEnds ? 1 : 0) && differenceInCalendarDays2(to, date) >= (excludeEnds ? 1 : 0)) : !excludeEnds && to ? isSameDay2(to, date) : !excludeEnds && from ? isSameDay2(from, date) : !1;
}

// node_modules/react-day-picker/dist/esm/utils/typeguards.js
function isDateInterval(matcher) {
  return !!(matcher && typeof matcher == "object" && "before" in matcher && "after" in matcher);
}
function isDateRange(value) {
  return !!(value && typeof value == "object" && "from" in value);
}
function isDateAfterType(value) {
  return !!(value && typeof value == "object" && "after" in value);
}
function isDateBeforeType(value) {
  return !!(value && typeof value == "object" && "before" in value);
}
function isDayOfWeekType(value) {
  return !!(value && typeof value == "object" && "dayOfWeek" in value);
}
function isDatesArray(value, dateLib) {
  return Array.isArray(value) && value.every(dateLib.isDate);
}

// node_modules/react-day-picker/dist/esm/utils/dateMatchModifiers.js
function dateMatchModifiers(date, matchers, dateLib = defaultDateLib) {
  let matchersArr = Array.isArray(matchers) ? matchers : [matchers], { isSameDay: isSameDay2, differenceInCalendarDays: differenceInCalendarDays2, isAfter: isAfter2 } = dateLib;
  return matchersArr.some((matcher) => {
    if (typeof matcher == "boolean")
      return matcher;
    if (dateLib.isDate(matcher))
      return isSameDay2(date, matcher);
    if (isDatesArray(matcher, dateLib))
      return matcher.some((matcherDate) => isSameDay2(date, matcherDate));
    if (isDateRange(matcher))
      return rangeIncludesDate(matcher, date, !1, dateLib);
    if (isDayOfWeekType(matcher))
      return Array.isArray(matcher.dayOfWeek) ? matcher.dayOfWeek.includes(date.getDay()) : matcher.dayOfWeek === date.getDay();
    if (isDateInterval(matcher)) {
      let diffBefore = differenceInCalendarDays2(matcher.before, date), diffAfter = differenceInCalendarDays2(matcher.after, date), isDayBefore = diffBefore > 0, isDayAfter = diffAfter < 0;
      return isAfter2(matcher.before, matcher.after) ? isDayAfter && isDayBefore : isDayBefore || isDayAfter;
    }
    return isDateAfterType(matcher) ? differenceInCalendarDays2(date, matcher.after) > 0 : isDateBeforeType(matcher) ? differenceInCalendarDays2(matcher.before, date) > 0 : typeof matcher == "function" ? matcher(date) : !1;
  });
}

// node_modules/react-day-picker/dist/esm/helpers/createGetModifiers.js
function createGetModifiers(days, props, navStart, navEnd, dateLib) {
  let { disabled, hidden, modifiers, showOutsideDays, broadcastCalendar, today = dateLib.today() } = props, { isSameDay: isSameDay2, isSameMonth: isSameMonth2, startOfMonth: startOfMonth2, isBefore: isBefore2, endOfMonth: endOfMonth2, isAfter: isAfter2 } = dateLib, computedNavStart = navStart && startOfMonth2(navStart), computedNavEnd = navEnd && endOfMonth2(navEnd), internalModifiersMap = {
    [DayFlag.focused]: [],
    [DayFlag.outside]: [],
    [DayFlag.disabled]: [],
    [DayFlag.hidden]: [],
    [DayFlag.today]: []
  }, customModifiersMap = {};
  for (let day of days) {
    let { date, displayMonth } = day, isOutside = !!(displayMonth && !isSameMonth2(date, displayMonth)), isBeforeNavStart = !!(computedNavStart && isBefore2(date, computedNavStart)), isAfterNavEnd = !!(computedNavEnd && isAfter2(date, computedNavEnd)), isDisabled = !!(disabled && dateMatchModifiers(date, disabled, dateLib)), isHidden2 = !!(hidden && dateMatchModifiers(date, hidden, dateLib)) || isBeforeNavStart || isAfterNavEnd || // Broadcast calendar will show outside days as default
    !broadcastCalendar && !showOutsideDays && isOutside || broadcastCalendar && showOutsideDays === !1 && isOutside, isToday = isSameDay2(date, today);
    isOutside && internalModifiersMap.outside.push(day), isDisabled && internalModifiersMap.disabled.push(day), isHidden2 && internalModifiersMap.hidden.push(day), isToday && internalModifiersMap.today.push(day), modifiers && Object.keys(modifiers).forEach((name) => {
      let modifierValue = modifiers?.[name];
      modifierValue && dateMatchModifiers(date, modifierValue, dateLib) && (customModifiersMap[name] ? customModifiersMap[name].push(day) : customModifiersMap[name] = [day]);
    });
  }
  return (day) => {
    let dayFlags = {
      [DayFlag.focused]: !1,
      [DayFlag.disabled]: !1,
      [DayFlag.hidden]: !1,
      [DayFlag.outside]: !1,
      [DayFlag.today]: !1
    }, customModifiers = {};
    for (let name in internalModifiersMap) {
      let days2 = internalModifiersMap[name];
      dayFlags[name] = days2.some((d) => d === day);
    }
    for (let name in customModifiersMap)
      customModifiers[name] = customModifiersMap[name].some((d) => d === day);
    return {
      ...dayFlags,
      // custom modifiers should override all the previous ones
      ...customModifiers
    };
  };
}

// node_modules/react-day-picker/dist/esm/helpers/getClassNamesForModifiers.js
function getClassNamesForModifiers(modifiers, classNames, modifiersClassNames = {}) {
  return Object.entries(modifiers).filter(([, active]) => active === !0).reduce((previousValue, [key]) => (modifiersClassNames[key] ? previousValue.push(modifiersClassNames[key]) : classNames[DayFlag[key]] ? previousValue.push(classNames[DayFlag[key]]) : classNames[SelectionState[key]] && previousValue.push(classNames[SelectionState[key]]), previousValue), [classNames[UI.Day]]);
}

// node_modules/react-day-picker/dist/esm/helpers/getComponents.js
function getComponents(customComponents) {
  return {
    ...custom_components_exports,
    ...customComponents
  };
}

// node_modules/react-day-picker/dist/esm/helpers/getDataAttributes.js
function getDataAttributes(props) {
  let dataAttributes = {
    "data-mode": props.mode ?? void 0,
    "data-required": "required" in props ? props.required : void 0,
    "data-multiple-months": props.numberOfMonths && props.numberOfMonths > 1 || void 0,
    "data-week-numbers": props.showWeekNumber || void 0,
    "data-broadcast-calendar": props.broadcastCalendar || void 0,
    "data-nav-layout": props.navLayout || void 0
  };
  return Object.entries(props).forEach(([key, val]) => {
    key.startsWith("data-") && (dataAttributes[key] = val);
  }), dataAttributes;
}

// node_modules/react-day-picker/dist/esm/helpers/getDefaultClassNames.js
function getDefaultClassNames() {
  let classNames = {};
  for (let key in UI)
    classNames[UI[key]] = "rdp-".concat(UI[key]);
  for (let key in DayFlag)
    classNames[DayFlag[key]] = "rdp-".concat(DayFlag[key]);
  for (let key in SelectionState)
    classNames[SelectionState[key]] = "rdp-".concat(SelectionState[key]);
  for (let key in Animation)
    classNames[Animation[key]] = "rdp-".concat(Animation[key]);
  return classNames;
}

// node_modules/react-day-picker/dist/esm/formatters/index.js
var formatters_exports = {};
__export(formatters_exports, {
  formatCaption: () => formatCaption,
  formatDay: () => formatDay,
  formatMonthCaption: () => formatMonthCaption,
  formatMonthDropdown: () => formatMonthDropdown,
  formatWeekNumber: () => formatWeekNumber,
  formatWeekNumberHeader: () => formatWeekNumberHeader,
  formatWeekdayName: () => formatWeekdayName,
  formatYearCaption: () => formatYearCaption,
  formatYearDropdown: () => formatYearDropdown
});

// node_modules/react-day-picker/dist/esm/formatters/formatCaption.js
function formatCaption(month, options2, dateLib) {
  return (dateLib ?? new DateLib(options2)).formatMonthYear(month);
}
var formatMonthCaption = formatCaption;

// node_modules/react-day-picker/dist/esm/formatters/formatDay.js
function formatDay(date, options2, dateLib) {
  return (dateLib ?? new DateLib(options2)).format(date, "d");
}

// node_modules/react-day-picker/dist/esm/formatters/formatMonthDropdown.js
function formatMonthDropdown(month, dateLib = defaultDateLib) {
  return dateLib.format(month, "LLLL");
}

// node_modules/react-day-picker/dist/esm/formatters/formatWeekdayName.js
function formatWeekdayName(weekday, options2, dateLib) {
  return (dateLib ?? new DateLib(options2)).format(weekday, "cccccc");
}

// node_modules/react-day-picker/dist/esm/formatters/formatWeekNumber.js
function formatWeekNumber(weekNumber, dateLib = defaultDateLib) {
  return weekNumber < 10 ? dateLib.formatNumber("0".concat(weekNumber.toLocaleString())) : dateLib.formatNumber("".concat(weekNumber.toLocaleString()));
}

// node_modules/react-day-picker/dist/esm/formatters/formatWeekNumberHeader.js
function formatWeekNumberHeader() {
  return "";
}

// node_modules/react-day-picker/dist/esm/formatters/formatYearDropdown.js
function formatYearDropdown(year, dateLib = defaultDateLib) {
  return dateLib.format(year, "yyyy");
}
var formatYearCaption = formatYearDropdown;

// node_modules/react-day-picker/dist/esm/helpers/getFormatters.js
function getFormatters(customFormatters) {
  return customFormatters?.formatMonthCaption && !customFormatters.formatCaption && (customFormatters.formatCaption = customFormatters.formatMonthCaption), customFormatters?.formatYearCaption && !customFormatters.formatYearDropdown && (customFormatters.formatYearDropdown = customFormatters.formatYearCaption), {
    ...formatters_exports,
    ...customFormatters
  };
}

// node_modules/react-day-picker/dist/esm/labels/index.js
var labels_exports = {};
__export(labels_exports, {
  labelCaption: () => labelCaption,
  labelDay: () => labelDay,
  labelDayButton: () => labelDayButton,
  labelGrid: () => labelGrid,
  labelGridcell: () => labelGridcell,
  labelMonthDropdown: () => labelMonthDropdown,
  labelNav: () => labelNav,
  labelNext: () => labelNext,
  labelPrevious: () => labelPrevious,
  labelWeekNumber: () => labelWeekNumber,
  labelWeekNumberHeader: () => labelWeekNumberHeader,
  labelWeekday: () => labelWeekday,
  labelYearDropdown: () => labelYearDropdown
});

// node_modules/react-day-picker/dist/esm/labels/labelDayButton.js
function labelDayButton(date, modifiers, options2, dateLib) {
  let label = (dateLib ?? new DateLib(options2)).format(date, "PPPP");
  return modifiers.today && (label = "Today, ".concat(label)), modifiers.selected && (label = "".concat(label, ", selected")), label;
}
var labelDay = labelDayButton;

// node_modules/react-day-picker/dist/esm/labels/labelGrid.js
function labelGrid(date, options2, dateLib) {
  return (dateLib ?? new DateLib(options2)).formatMonthYear(date);
}
var labelCaption = labelGrid;

// node_modules/react-day-picker/dist/esm/labels/labelGridcell.js
function labelGridcell(date, modifiers, options2, dateLib) {
  let label = (dateLib ?? new DateLib(options2)).format(date, "PPPP");
  return modifiers?.today && (label = "Today, ".concat(label)), label;
}

// node_modules/react-day-picker/dist/esm/labels/labelMonthDropdown.js
function labelMonthDropdown(_options) {
  return "Choose the Month";
}

// node_modules/react-day-picker/dist/esm/labels/labelNav.js
function labelNav() {
  return "";
}

// node_modules/react-day-picker/dist/esm/labels/labelNext.js
var defaultLabel = "Go to the Next Month";
function labelNext(_month, _options) {
  return defaultLabel;
}

// node_modules/react-day-picker/dist/esm/labels/labelPrevious.js
function labelPrevious(_month) {
  return "Go to the Previous Month";
}

// node_modules/react-day-picker/dist/esm/labels/labelWeekday.js
function labelWeekday(date, options2, dateLib) {
  return (dateLib ?? new DateLib(options2)).format(date, "cccc");
}

// node_modules/react-day-picker/dist/esm/labels/labelWeekNumber.js
function labelWeekNumber(weekNumber, _options) {
  return "Week ".concat(weekNumber);
}

// node_modules/react-day-picker/dist/esm/labels/labelWeekNumberHeader.js
function labelWeekNumberHeader(_options) {
  return "Week Number";
}

// node_modules/react-day-picker/dist/esm/labels/labelYearDropdown.js
function labelYearDropdown(_options) {
  return "Choose the Year";
}

// node_modules/react-day-picker/dist/esm/helpers/getLabels.js
var resolveLabel = (defaultLabel2, customLabel, localeLabel) => customLabel || (localeLabel ? typeof localeLabel == "function" ? localeLabel : (..._args) => localeLabel : defaultLabel2);
function getLabels(customLabels, options2) {
  let localeLabels = options2.locale?.labels ?? {};
  return {
    ...labels_exports,
    ...customLabels ?? {},
    labelDayButton: resolveLabel(labelDayButton, customLabels?.labelDayButton, localeLabels.labelDayButton),
    labelMonthDropdown: resolveLabel(labelMonthDropdown, customLabels?.labelMonthDropdown, localeLabels.labelMonthDropdown),
    labelNext: resolveLabel(labelNext, customLabels?.labelNext, localeLabels.labelNext),
    labelPrevious: resolveLabel(labelPrevious, customLabels?.labelPrevious, localeLabels.labelPrevious),
    labelWeekNumber: resolveLabel(labelWeekNumber, customLabels?.labelWeekNumber, localeLabels.labelWeekNumber),
    labelYearDropdown: resolveLabel(labelYearDropdown, customLabels?.labelYearDropdown, localeLabels.labelYearDropdown),
    labelGrid: resolveLabel(labelGrid, customLabels?.labelGrid, localeLabels.labelGrid),
    labelGridcell: resolveLabel(labelGridcell, customLabels?.labelGridcell, localeLabels.labelGridcell),
    labelNav: resolveLabel(labelNav, customLabels?.labelNav, localeLabels.labelNav),
    labelWeekNumberHeader: resolveLabel(labelWeekNumberHeader, customLabels?.labelWeekNumberHeader, localeLabels.labelWeekNumberHeader),
    labelWeekday: resolveLabel(labelWeekday, customLabels?.labelWeekday, localeLabels.labelWeekday)
  };
}

// node_modules/react-day-picker/dist/esm/helpers/getMonthOptions.js
function getMonthOptions(displayMonth, navStart, navEnd, formatters2, dateLib) {
  let { startOfMonth: startOfMonth2, startOfYear: startOfYear2, endOfYear: endOfYear2, eachMonthOfInterval: eachMonthOfInterval2, getMonth: getMonth2 } = dateLib;
  return eachMonthOfInterval2({
    start: startOfYear2(displayMonth),
    end: endOfYear2(displayMonth)
  }).map((month) => {
    let label = formatters2.formatMonthDropdown(month, dateLib), value = getMonth2(month), disabled = navStart && month < startOfMonth2(navStart) || navEnd && month > startOfMonth2(navEnd) || !1;
    return { value, label, disabled };
  });
}

// node_modules/react-day-picker/dist/esm/helpers/getStyleForModifiers.js
function getStyleForModifiers(dayModifiers, styles = {}, modifiersStyles = {}) {
  let style = { ...styles?.[UI.Day] };
  return Object.entries(dayModifiers).filter(([, active]) => active === !0).forEach(([modifier]) => {
    style = {
      ...style,
      ...modifiersStyles?.[modifier]
    };
  }), style;
}

// node_modules/react-day-picker/dist/esm/helpers/getWeekdays.js
function getWeekdays(dateLib, ISOWeek, broadcastCalendar, today) {
  let referenceToday = today ?? dateLib.today(), start = broadcastCalendar ? dateLib.startOfBroadcastWeek(referenceToday, dateLib) : ISOWeek ? dateLib.startOfISOWeek(referenceToday) : dateLib.startOfWeek(referenceToday), days = [];
  for (let i = 0; i < 7; i++) {
    let day = dateLib.addDays(start, i);
    days.push(day);
  }
  return days;
}

// node_modules/react-day-picker/dist/esm/helpers/getYearOptions.js
function getYearOptions(navStart, navEnd, formatters2, dateLib, reverse = !1) {
  if (!navStart || !navEnd)
    return;
  let { startOfYear: startOfYear2, endOfYear: endOfYear2, eachYearOfInterval: eachYearOfInterval2, getYear: getYear2 } = dateLib, firstNavYear = startOfYear2(navStart), lastNavYear = endOfYear2(navEnd), years = eachYearOfInterval2({ start: firstNavYear, end: lastNavYear });
  return reverse && years.reverse(), years.map((year) => {
    let label = formatters2.formatYearDropdown(year, dateLib);
    return {
      value: getYear2(year),
      label,
      disabled: !1
    };
  });
}

// node_modules/react-day-picker/dist/esm/noonDateLib.js
function createNoonOverrides(timeZone, options2 = {}) {
  let { weekStartsOn, locale } = options2, fallbackWeekStartsOn = weekStartsOn ?? locale?.options?.weekStartsOn ?? 0, toNoonTZDate = (date) => {
    let normalizedDate = typeof date == "number" || typeof date == "string" ? new Date(date) : date;
    return new TZDate(normalizedDate.getFullYear(), normalizedDate.getMonth(), normalizedDate.getDate(), 12, 0, 0, timeZone);
  }, toCalendarDate = (date) => {
    let zoned = toNoonTZDate(date);
    return new Date(zoned.getFullYear(), zoned.getMonth(), zoned.getDate(), 0, 0, 0, 0);
  };
  return {
    today: () => toNoonTZDate(TZDate.tz(timeZone)),
    newDate: (year, monthIndex, date) => new TZDate(year, monthIndex, date, 12, 0, 0, timeZone),
    startOfDay: (date) => toNoonTZDate(date),
    startOfWeek: (date, options3) => {
      let base = toNoonTZDate(date), weekStartsOnValue = options3?.weekStartsOn ?? fallbackWeekStartsOn, diff = (base.getDay() - weekStartsOnValue + 7) % 7;
      return base.setDate(base.getDate() - diff), base;
    },
    startOfISOWeek: (date) => {
      let base = toNoonTZDate(date), diff = (base.getDay() - 1 + 7) % 7;
      return base.setDate(base.getDate() - diff), base;
    },
    startOfMonth: (date) => {
      let base = toNoonTZDate(date);
      return base.setDate(1), base;
    },
    startOfYear: (date) => {
      let base = toNoonTZDate(date);
      return base.setMonth(0, 1), base;
    },
    endOfWeek: (date, options3) => {
      let base = toNoonTZDate(date), diff = (((options3?.weekStartsOn ?? fallbackWeekStartsOn) + 6) % 7 - base.getDay() + 7) % 7;
      return base.setDate(base.getDate() + diff), base;
    },
    endOfISOWeek: (date) => {
      let base = toNoonTZDate(date), diff = (7 - base.getDay()) % 7;
      return base.setDate(base.getDate() + diff), base;
    },
    endOfMonth: (date) => {
      let base = toNoonTZDate(date);
      return base.setMonth(base.getMonth() + 1, 0), base;
    },
    endOfYear: (date) => {
      let base = toNoonTZDate(date);
      return base.setMonth(11, 31), base;
    },
    eachMonthOfInterval: (interval) => {
      let start = toNoonTZDate(interval.start), end = toNoonTZDate(interval.end), result = [], cursor = new TZDate(start.getFullYear(), start.getMonth(), 1, 12, 0, 0, timeZone), endKey = end.getFullYear() * 12 + end.getMonth();
      for (; cursor.getFullYear() * 12 + cursor.getMonth() <= endKey; )
        result.push(new TZDate(cursor, timeZone)), cursor.setMonth(cursor.getMonth() + 1, 1);
      return result;
    },
    // Normalize to noon once before arithmetic (avoid DST/midnight edge cases),
    // mutate the same TZDate, and return it.
    addDays: (date, amount) => {
      let base = toNoonTZDate(date);
      return base.setDate(base.getDate() + amount), base;
    },
    addWeeks: (date, amount) => {
      let base = toNoonTZDate(date);
      return base.setDate(base.getDate() + amount * 7), base;
    },
    addMonths: (date, amount) => {
      let base = toNoonTZDate(date);
      return base.setMonth(base.getMonth() + amount), base;
    },
    addYears: (date, amount) => {
      let base = toNoonTZDate(date);
      return base.setFullYear(base.getFullYear() + amount), base;
    },
    eachYearOfInterval: (interval) => {
      let start = toNoonTZDate(interval.start), end = toNoonTZDate(interval.end), years = [], cursor = new TZDate(start.getFullYear(), 0, 1, 12, 0, 0, timeZone);
      for (; cursor.getFullYear() <= end.getFullYear(); )
        years.push(new TZDate(cursor, timeZone)), cursor.setFullYear(cursor.getFullYear() + 1, 0, 1);
      return years;
    },
    getWeek: (date, options3) => {
      let base = toCalendarDate(date);
      return getWeek(base, {
        weekStartsOn: options3?.weekStartsOn ?? fallbackWeekStartsOn,
        firstWeekContainsDate: options3?.firstWeekContainsDate ?? locale?.options?.firstWeekContainsDate ?? 1
      });
    },
    getISOWeek: (date) => {
      let base = toCalendarDate(date);
      return getISOWeek(base);
    },
    differenceInCalendarDays: (dateLeft, dateRight) => {
      let left = toCalendarDate(dateLeft), right = toCalendarDate(dateRight);
      return differenceInCalendarDays(left, right);
    },
    differenceInCalendarMonths: (dateLeft, dateRight) => {
      let left = toCalendarDate(dateLeft), right = toCalendarDate(dateRight);
      return differenceInCalendarMonths(left, right);
    }
  };
}

// node_modules/react-day-picker/dist/esm/useAnimation.js
var import_react31 = require("react");
var asHtmlElement = (element) => element instanceof HTMLElement ? element : null, queryMonthEls = (element) => [
  ...element.querySelectorAll("[data-animated-month]") ?? []
], queryMonthEl = (element) => asHtmlElement(element.querySelector("[data-animated-month]")), queryCaptionEl = (element) => asHtmlElement(element.querySelector("[data-animated-caption]")), queryWeeksEl = (element) => asHtmlElement(element.querySelector("[data-animated-weeks]")), queryNavEl = (element) => asHtmlElement(element.querySelector("[data-animated-nav]")), queryWeekdaysEl = (element) => asHtmlElement(element.querySelector("[data-animated-weekdays]"));
function useAnimation(rootElRef, enabled, { classNames, months, focused, dateLib }) {
  let previousRootElSnapshotRef = (0, import_react31.useRef)(null), previousMonthsRef = (0, import_react31.useRef)(months), animatingRef = (0, import_react31.useRef)(!1);
  (0, import_react31.useLayoutEffect)(() => {
    let previousMonths = previousMonthsRef.current;
    if (previousMonthsRef.current = months, !enabled || !rootElRef.current || // safety check because the ref can be set to anything by consumers
    !(rootElRef.current instanceof HTMLElement) || // validation required for the animation to work as expected
    months.length === 0 || previousMonths.length === 0 || months.length !== previousMonths.length)
      return;
    let isSameMonth2 = dateLib.isSameMonth(months[0].date, previousMonths[0].date), isAfterPreviousMonth = dateLib.isAfter(months[0].date, previousMonths[0].date), captionAnimationClass = isAfterPreviousMonth ? classNames[Animation.caption_after_enter] : classNames[Animation.caption_before_enter], weeksAnimationClass = isAfterPreviousMonth ? classNames[Animation.weeks_after_enter] : classNames[Animation.weeks_before_enter], previousRootElSnapshot = previousRootElSnapshotRef.current, rootElSnapshot = rootElRef.current.cloneNode(!0);
    if (rootElSnapshot instanceof HTMLElement ? (queryMonthEls(rootElSnapshot).forEach((currentMonthElSnapshot) => {
      if (!(currentMonthElSnapshot instanceof HTMLElement))
        return;
      let previousMonthElSnapshot = queryMonthEl(currentMonthElSnapshot);
      previousMonthElSnapshot && currentMonthElSnapshot.contains(previousMonthElSnapshot) && currentMonthElSnapshot.removeChild(previousMonthElSnapshot);
      let captionEl = queryCaptionEl(currentMonthElSnapshot);
      captionEl && captionEl.classList.remove(captionAnimationClass);
      let weeksEl = queryWeeksEl(currentMonthElSnapshot);
      weeksEl && weeksEl.classList.remove(weeksAnimationClass);
    }), previousRootElSnapshotRef.current = rootElSnapshot) : previousRootElSnapshotRef.current = null, animatingRef.current || isSameMonth2 || // skip animation if a day is focused because it can cause issues to the animation and is better for a11y
    focused)
      return;
    let previousMonthEls = previousRootElSnapshot instanceof HTMLElement ? queryMonthEls(previousRootElSnapshot) : [], currentMonthEls = queryMonthEls(rootElRef.current);
    if (currentMonthEls?.every((el) => el instanceof HTMLElement) && previousMonthEls && previousMonthEls.every((el) => el instanceof HTMLElement)) {
      animatingRef.current = !0;
      let cleanUpFunctions = [];
      rootElRef.current.style.isolation = "isolate";
      let navEl = queryNavEl(rootElRef.current);
      navEl && (navEl.style.zIndex = "1"), currentMonthEls.forEach((currentMonthEl, index2) => {
        let previousMonthEl = previousMonthEls[index2];
        if (!previousMonthEl)
          return;
        currentMonthEl.style.position = "relative", currentMonthEl.style.overflow = "hidden";
        let captionEl = queryCaptionEl(currentMonthEl);
        captionEl && captionEl.classList.add(captionAnimationClass);
        let weeksEl = queryWeeksEl(currentMonthEl);
        weeksEl && weeksEl.classList.add(weeksAnimationClass);
        let cleanUp = () => {
          animatingRef.current = !1, rootElRef.current && (rootElRef.current.style.isolation = ""), navEl && (navEl.style.zIndex = ""), captionEl && captionEl.classList.remove(captionAnimationClass), weeksEl && weeksEl.classList.remove(weeksAnimationClass), currentMonthEl.style.position = "", currentMonthEl.style.overflow = "", currentMonthEl.contains(previousMonthEl) && currentMonthEl.removeChild(previousMonthEl);
        };
        cleanUpFunctions.push(cleanUp), previousMonthEl.style.pointerEvents = "none", previousMonthEl.style.position = "absolute", previousMonthEl.style.overflow = "hidden", previousMonthEl.setAttribute("aria-hidden", "true");
        let previousWeekdaysEl = queryWeekdaysEl(previousMonthEl);
        previousWeekdaysEl && (previousWeekdaysEl.style.opacity = "0");
        let previousCaptionEl = queryCaptionEl(previousMonthEl);
        previousCaptionEl && (previousCaptionEl.classList.add(isAfterPreviousMonth ? classNames[Animation.caption_before_exit] : classNames[Animation.caption_after_exit]), previousCaptionEl.addEventListener("animationend", cleanUp));
        let previousWeeksEl = queryWeeksEl(previousMonthEl);
        previousWeeksEl && previousWeeksEl.classList.add(isAfterPreviousMonth ? classNames[Animation.weeks_before_exit] : classNames[Animation.weeks_after_exit]), currentMonthEl.insertBefore(previousMonthEl, currentMonthEl.firstChild);
      });
    }
  });
}

// node_modules/react-day-picker/dist/esm/useCalendar.js
var import_react33 = require("react");

// node_modules/react-day-picker/dist/esm/helpers/getDates.js
function getDates(displayMonths, maxDate, props, dateLib) {
  let firstMonth = displayMonths[0], lastMonth = displayMonths[displayMonths.length - 1], { ISOWeek, fixedWeeks, broadcastCalendar } = props ?? {}, { addDays: addDays2, differenceInCalendarDays: differenceInCalendarDays2, differenceInCalendarMonths: differenceInCalendarMonths2, endOfBroadcastWeek: endOfBroadcastWeek2, endOfISOWeek: endOfISOWeek2, endOfMonth: endOfMonth2, endOfWeek: endOfWeek2, isAfter: isAfter2, startOfBroadcastWeek: startOfBroadcastWeek2, startOfISOWeek: startOfISOWeek2, startOfWeek: startOfWeek2 } = dateLib, startWeekFirstDate = broadcastCalendar ? startOfBroadcastWeek2(firstMonth, dateLib) : ISOWeek ? startOfISOWeek2(firstMonth) : startOfWeek2(firstMonth), displayMonthsWeekEnd = broadcastCalendar ? endOfBroadcastWeek2(lastMonth) : ISOWeek ? endOfISOWeek2(endOfMonth2(lastMonth)) : endOfWeek2(endOfMonth2(lastMonth)), constraintWeekEnd = maxDate && (broadcastCalendar ? endOfBroadcastWeek2(maxDate) : ISOWeek ? endOfISOWeek2(maxDate) : endOfWeek2(maxDate)), gridEndDate = constraintWeekEnd && isAfter2(displayMonthsWeekEnd, constraintWeekEnd) ? constraintWeekEnd : displayMonthsWeekEnd, nOfDays = differenceInCalendarDays2(gridEndDate, startWeekFirstDate), nOfMonths = differenceInCalendarMonths2(lastMonth, firstMonth) + 1, dates = [];
  for (let i = 0; i <= nOfDays; i++) {
    let date = addDays2(startWeekFirstDate, i);
    dates.push(date);
  }
  let extraDates = (broadcastCalendar ? 35 : 42) * nOfMonths;
  if (fixedWeeks && dates.length < extraDates) {
    let daysToAdd = extraDates - dates.length;
    for (let i = 0; i < daysToAdd; i++) {
      let date = addDays2(dates[dates.length - 1], 1);
      dates.push(date);
    }
  }
  return dates;
}

// node_modules/react-day-picker/dist/esm/helpers/getDays.js
function getDays(calendarMonths) {
  let initialDays = [];
  return calendarMonths.reduce((days, month) => {
    let weekDays = month.weeks.reduce((weekDays2, week) => weekDays2.concat(week.days.slice()), initialDays.slice());
    return days.concat(weekDays.slice());
  }, initialDays.slice());
}

// node_modules/react-day-picker/dist/esm/helpers/getDisplayMonths.js
function getDisplayMonths(firstDisplayedMonth, calendarEndMonth, props, dateLib) {
  let { numberOfMonths = 1 } = props, months = [];
  for (let i = 0; i < numberOfMonths; i++) {
    let month = dateLib.addMonths(firstDisplayedMonth, i);
    if (calendarEndMonth && month > calendarEndMonth)
      break;
    months.push(month);
  }
  return months;
}

// node_modules/react-day-picker/dist/esm/helpers/getInitialMonth.js
function getInitialMonth(props, navStart, navEnd, dateLib) {
  let { month, defaultMonth, today = dateLib.today(), numberOfMonths = 1 } = props, initialMonth = month || defaultMonth || today, { differenceInCalendarMonths: differenceInCalendarMonths2, addMonths: addMonths2, startOfMonth: startOfMonth2 } = dateLib;
  if (navEnd && differenceInCalendarMonths2(navEnd, initialMonth) < numberOfMonths - 1) {
    let offset4 = -1 * (numberOfMonths - 1);
    initialMonth = addMonths2(navEnd, offset4);
  }
  return navStart && differenceInCalendarMonths2(initialMonth, navStart) < 0 && (initialMonth = navStart), startOfMonth2(initialMonth);
}

// node_modules/react-day-picker/dist/esm/helpers/getMonths.js
function getMonths(displayMonths, dates, props, dateLib) {
  let { addDays: addDays2, endOfBroadcastWeek: endOfBroadcastWeek2, endOfISOWeek: endOfISOWeek2, endOfMonth: endOfMonth2, endOfWeek: endOfWeek2, getISOWeek: getISOWeek2, getWeek: getWeek2, startOfBroadcastWeek: startOfBroadcastWeek2, startOfISOWeek: startOfISOWeek2, startOfWeek: startOfWeek2 } = dateLib, dayPickerMonths = displayMonths.reduce((months, month) => {
    let firstDateOfFirstWeek = props.broadcastCalendar ? startOfBroadcastWeek2(month, dateLib) : props.ISOWeek ? startOfISOWeek2(month) : startOfWeek2(month), lastDateOfLastWeek = props.broadcastCalendar ? endOfBroadcastWeek2(month) : props.ISOWeek ? endOfISOWeek2(endOfMonth2(month)) : endOfWeek2(endOfMonth2(month)), monthDates = dates.filter((date) => date >= firstDateOfFirstWeek && date <= lastDateOfLastWeek), nrOfDaysWithFixedWeeks = props.broadcastCalendar ? 35 : 42;
    if (props.fixedWeeks && monthDates.length < nrOfDaysWithFixedWeeks) {
      let extraDates = dates.filter((date) => {
        let daysToAdd = nrOfDaysWithFixedWeeks - monthDates.length;
        return date > lastDateOfLastWeek && date <= addDays2(lastDateOfLastWeek, daysToAdd);
      });
      monthDates.push(...extraDates);
    }
    let weeks = monthDates.reduce((weeks2, date) => {
      let weekNumber = props.ISOWeek ? getISOWeek2(date) : getWeek2(date), week = weeks2.find((week2) => week2.weekNumber === weekNumber), day = new CalendarDay(date, month, dateLib);
      return week ? week.days.push(day) : weeks2.push(new CalendarWeek(weekNumber, [day])), weeks2;
    }, []), dayPickerMonth = new CalendarMonth(month, weeks);
    return months.push(dayPickerMonth), months;
  }, []);
  return props.reverseMonths ? dayPickerMonths.reverse() : dayPickerMonths;
}

// node_modules/react-day-picker/dist/esm/helpers/getNavMonth.js
function getNavMonths(props, dateLib) {
  let { startMonth, endMonth } = props, { startOfYear: startOfYear2, startOfDay: startOfDay2, startOfMonth: startOfMonth2, endOfMonth: endOfMonth2, addYears: addYears2, endOfYear: endOfYear2, newDate, today } = dateLib, { fromYear, toYear, fromMonth, toMonth } = props;
  !startMonth && fromMonth && (startMonth = fromMonth), !startMonth && fromYear && (startMonth = dateLib.newDate(fromYear, 0, 1)), !endMonth && toMonth && (endMonth = toMonth), !endMonth && toYear && (endMonth = newDate(toYear, 11, 31));
  let hasYearDropdown = props.captionLayout === "dropdown" || props.captionLayout === "dropdown-years";
  return startMonth ? startMonth = startOfMonth2(startMonth) : fromYear ? startMonth = newDate(fromYear, 0, 1) : !startMonth && hasYearDropdown && (startMonth = startOfYear2(addYears2(props.today ?? today(), -100))), endMonth ? endMonth = endOfMonth2(endMonth) : toYear ? endMonth = newDate(toYear, 11, 31) : !endMonth && hasYearDropdown && (endMonth = endOfYear2(props.today ?? today())), [
    startMonth && startOfDay2(startMonth),
    endMonth && startOfDay2(endMonth)
  ];
}

// node_modules/react-day-picker/dist/esm/helpers/getNextMonth.js
function getNextMonth(firstDisplayedMonth, calendarEndMonth, options2, dateLib) {
  if (options2.disableNavigation)
    return;
  let { pagedNavigation, numberOfMonths = 1 } = options2, { startOfMonth: startOfMonth2, addMonths: addMonths2, differenceInCalendarMonths: differenceInCalendarMonths2 } = dateLib, offset4 = pagedNavigation ? numberOfMonths : 1, month = startOfMonth2(firstDisplayedMonth);
  if (!calendarEndMonth)
    return addMonths2(month, offset4);
  if (!(differenceInCalendarMonths2(calendarEndMonth, firstDisplayedMonth) < numberOfMonths))
    return addMonths2(month, offset4);
}

// node_modules/react-day-picker/dist/esm/helpers/getPreviousMonth.js
function getPreviousMonth(firstDisplayedMonth, calendarStartMonth, options2, dateLib) {
  if (options2.disableNavigation)
    return;
  let { pagedNavigation, numberOfMonths } = options2, { startOfMonth: startOfMonth2, addMonths: addMonths2, differenceInCalendarMonths: differenceInCalendarMonths2 } = dateLib, offset4 = pagedNavigation ? numberOfMonths ?? 1 : 1, month = startOfMonth2(firstDisplayedMonth);
  if (!calendarStartMonth)
    return addMonths2(month, -offset4);
  if (!(differenceInCalendarMonths2(month, calendarStartMonth) <= 0))
    return addMonths2(month, -offset4);
}

// node_modules/react-day-picker/dist/esm/helpers/getWeeks.js
function getWeeks(months) {
  let initialWeeks = [];
  return months.reduce((weeks, month) => weeks.concat(month.weeks.slice()), initialWeeks.slice());
}

// node_modules/react-day-picker/dist/esm/helpers/useControlledValue.js
var import_react32 = require("react");
function useControlledValue(defaultValue, controlledValue) {
  let [uncontrolledValue, setValue] = (0, import_react32.useState)(defaultValue);
  return [controlledValue === void 0 ? uncontrolledValue : controlledValue, setValue];
}

// node_modules/react-day-picker/dist/esm/useCalendar.js
function useCalendar(props, dateLib) {
  let [navStart, navEnd] = getNavMonths(props, dateLib), { startOfMonth: startOfMonth2, endOfMonth: endOfMonth2 } = dateLib, initialMonth = getInitialMonth(props, navStart, navEnd, dateLib), [firstMonth, setFirstMonth] = useControlledValue(
    initialMonth,
    // initialMonth is always computed from props.month if provided
    props.month ? initialMonth : void 0
  );
  (0, import_react33.useEffect)(() => {
    let newInitialMonth = getInitialMonth(props, navStart, navEnd, dateLib);
    setFirstMonth(newInitialMonth);
  }, [props.timeZone]);
  let { months, weeks, days, previousMonth, nextMonth } = (0, import_react33.useMemo)(() => {
    let displayMonths = getDisplayMonths(firstMonth, navEnd, { numberOfMonths: props.numberOfMonths }, dateLib), dates = getDates(displayMonths, props.endMonth ? endOfMonth2(props.endMonth) : void 0, {
      ISOWeek: props.ISOWeek,
      fixedWeeks: props.fixedWeeks,
      broadcastCalendar: props.broadcastCalendar
    }, dateLib), months2 = getMonths(displayMonths, dates, {
      broadcastCalendar: props.broadcastCalendar,
      fixedWeeks: props.fixedWeeks,
      ISOWeek: props.ISOWeek,
      reverseMonths: props.reverseMonths
    }, dateLib), weeks2 = getWeeks(months2), days2 = getDays(months2), previousMonth2 = getPreviousMonth(firstMonth, navStart, props, dateLib), nextMonth2 = getNextMonth(firstMonth, navEnd, props, dateLib);
    return {
      months: months2,
      weeks: weeks2,
      days: days2,
      previousMonth: previousMonth2,
      nextMonth: nextMonth2
    };
  }, [
    dateLib,
    firstMonth.getTime(),
    navEnd?.getTime(),
    navStart?.getTime(),
    props.disableNavigation,
    props.broadcastCalendar,
    props.endMonth?.getTime(),
    props.fixedWeeks,
    props.ISOWeek,
    props.numberOfMonths,
    props.pagedNavigation,
    props.reverseMonths
  ]), { disableNavigation, onMonthChange } = props, isDayInCalendar = (day) => weeks.some((week) => week.days.some((d) => d.isEqualTo(day))), goToMonth = (date) => {
    if (disableNavigation)
      return;
    let newMonth = startOfMonth2(date);
    navStart && newMonth < startOfMonth2(navStart) && (newMonth = startOfMonth2(navStart)), navEnd && newMonth > startOfMonth2(navEnd) && (newMonth = startOfMonth2(navEnd)), setFirstMonth(newMonth), onMonthChange?.(newMonth);
  };
  return {
    months,
    weeks,
    days,
    navStart,
    navEnd,
    previousMonth,
    nextMonth,
    goToMonth,
    goToDay: (day) => {
      isDayInCalendar(day) || goToMonth(day.date);
    }
  };
}

// node_modules/react-day-picker/dist/esm/useFocus.js
var import_react34 = require("react");

// node_modules/react-day-picker/dist/esm/helpers/calculateFocusTarget.js
var FocusTargetPriority;
(function(FocusTargetPriority2) {
  FocusTargetPriority2[FocusTargetPriority2.Today = 0] = "Today", FocusTargetPriority2[FocusTargetPriority2.Selected = 1] = "Selected", FocusTargetPriority2[FocusTargetPriority2.LastFocused = 2] = "LastFocused", FocusTargetPriority2[FocusTargetPriority2.FocusedModifier = 3] = "FocusedModifier";
})(FocusTargetPriority || (FocusTargetPriority = {}));
function isFocusableDay(modifiers) {
  return !modifiers[DayFlag.disabled] && !modifiers[DayFlag.hidden] && !modifiers[DayFlag.outside];
}
function calculateFocusTarget(days, getModifiers, isSelected, lastFocused) {
  let focusTarget, foundFocusTargetPriority = -1;
  for (let day of days) {
    let modifiers = getModifiers(day);
    isFocusableDay(modifiers) && (modifiers[DayFlag.focused] && foundFocusTargetPriority < FocusTargetPriority.FocusedModifier ? (focusTarget = day, foundFocusTargetPriority = FocusTargetPriority.FocusedModifier) : lastFocused?.isEqualTo(day) && foundFocusTargetPriority < FocusTargetPriority.LastFocused ? (focusTarget = day, foundFocusTargetPriority = FocusTargetPriority.LastFocused) : isSelected(day.date) && foundFocusTargetPriority < FocusTargetPriority.Selected ? (focusTarget = day, foundFocusTargetPriority = FocusTargetPriority.Selected) : modifiers[DayFlag.today] && foundFocusTargetPriority < FocusTargetPriority.Today && (focusTarget = day, foundFocusTargetPriority = FocusTargetPriority.Today));
  }
  return focusTarget || (focusTarget = days.find((day) => isFocusableDay(getModifiers(day)))), focusTarget;
}

// node_modules/react-day-picker/dist/esm/helpers/getFocusableDate.js
function getFocusableDate(moveBy, moveDir, refDate, navStart, navEnd, props, dateLib) {
  let { ISOWeek, broadcastCalendar } = props, { addDays: addDays2, addMonths: addMonths2, addWeeks: addWeeks2, addYears: addYears2, endOfBroadcastWeek: endOfBroadcastWeek2, endOfISOWeek: endOfISOWeek2, endOfWeek: endOfWeek2, max: max3, min: min3, startOfBroadcastWeek: startOfBroadcastWeek2, startOfISOWeek: startOfISOWeek2, startOfWeek: startOfWeek2 } = dateLib, focusableDate = {
    day: addDays2,
    week: addWeeks2,
    month: addMonths2,
    year: addYears2,
    startOfWeek: (date) => broadcastCalendar ? startOfBroadcastWeek2(date, dateLib) : ISOWeek ? startOfISOWeek2(date) : startOfWeek2(date),
    endOfWeek: (date) => broadcastCalendar ? endOfBroadcastWeek2(date) : ISOWeek ? endOfISOWeek2(date) : endOfWeek2(date)
  }[moveBy](refDate, moveDir === "after" ? 1 : -1);
  return moveDir === "before" && navStart ? focusableDate = max3([navStart, focusableDate]) : moveDir === "after" && navEnd && (focusableDate = min3([navEnd, focusableDate])), focusableDate;
}

// node_modules/react-day-picker/dist/esm/helpers/getNextFocus.js
function getNextFocus(moveBy, moveDir, refDay, calendarStartMonth, calendarEndMonth, props, dateLib, attempt = 0) {
  if (attempt > 365)
    return;
  let focusableDate = getFocusableDate(moveBy, moveDir, refDay.date, calendarStartMonth, calendarEndMonth, props, dateLib), isDisabled = !!(props.disabled && dateMatchModifiers(focusableDate, props.disabled, dateLib)), isHidden2 = !!(props.hidden && dateMatchModifiers(focusableDate, props.hidden, dateLib)), targetMonth = focusableDate, focusDay = new CalendarDay(focusableDate, targetMonth, dateLib);
  return !isDisabled && !isHidden2 ? focusDay : getNextFocus(moveBy, moveDir, focusDay, calendarStartMonth, calendarEndMonth, props, dateLib, attempt + 1);
}

// node_modules/react-day-picker/dist/esm/useFocus.js
function useFocus(props, calendar, getModifiers, isSelected, dateLib) {
  let { autoFocus } = props, [lastFocused, setLastFocused] = (0, import_react34.useState)(), focusTarget = calculateFocusTarget(calendar.days, getModifiers, isSelected || (() => !1), lastFocused), [focusedDay, setFocused] = (0, import_react34.useState)(autoFocus ? focusTarget : void 0);
  return {
    isFocusTarget: (day) => !!focusTarget?.isEqualTo(day),
    setFocused,
    focused: focusedDay,
    blur: () => {
      setLastFocused(focusedDay), setFocused(void 0);
    },
    moveFocus: (moveBy, moveDir) => {
      if (!focusedDay)
        return;
      let nextFocus = getNextFocus(moveBy, moveDir, focusedDay, calendar.navStart, calendar.navEnd, props, dateLib);
      nextFocus && (props.disableNavigation && !calendar.days.some((day) => day.isEqualTo(nextFocus)) || (calendar.goToDay(nextFocus), setFocused(nextFocus)));
    }
  };
}

// node_modules/react-day-picker/dist/esm/selection/useMulti.js
function useMulti(props, dateLib) {
  let { selected: initiallySelected, required, onSelect } = props, [internallySelected, setSelected] = useControlledValue(initiallySelected, onSelect ? initiallySelected : void 0), selected = onSelect ? initiallySelected : internallySelected, { isSameDay: isSameDay2 } = dateLib, isSelected = (date) => selected?.some((d) => isSameDay2(d, date)) ?? !1, { min: min3, max: max3 } = props;
  return {
    selected,
    select: (triggerDate, modifiers, e) => {
      let newDates = [...selected ?? []];
      if (isSelected(triggerDate)) {
        if (selected?.length === min3 || required && selected?.length === 1)
          return;
        newDates = selected?.filter((d) => !isSameDay2(d, triggerDate));
      } else
        selected?.length === max3 ? newDates = [triggerDate] : newDates = [...newDates, triggerDate];
      return onSelect || setSelected(newDates), onSelect?.(newDates, triggerDate, modifiers, e), newDates;
    },
    isSelected
  };
}

// node_modules/react-day-picker/dist/esm/utils/addToRange.js
function addToRange(date, initialRange, min3 = 0, max3 = 0, required = !1, dateLib = defaultDateLib) {
  let { from, to } = initialRange || {}, { isSameDay: isSameDay2, isAfter: isAfter2, isBefore: isBefore2 } = dateLib, range;
  if (!from && !to)
    range = { from: date, to: min3 > 0 ? void 0 : date };
  else if (from && !to)
    isSameDay2(from, date) ? min3 === 0 ? range = { from, to: date } : required ? range = { from, to: void 0 } : range = void 0 : isBefore2(date, from) ? range = { from: date, to: from } : range = { from, to: date };
  else if (from && to)
    if (isSameDay2(from, date) && isSameDay2(to, date))
      required ? range = { from, to } : range = void 0;
    else if (isSameDay2(from, date))
      range = { from, to: min3 > 0 ? void 0 : date };
    else if (isSameDay2(to, date))
      range = { from: date, to: min3 > 0 ? void 0 : date };
    else if (isBefore2(date, from))
      range = { from: date, to };
    else if (isAfter2(date, from))
      range = { from, to: date };
    else if (isAfter2(date, to))
      range = { from, to: date };
    else
      throw new Error("Invalid range");
  if (range?.from && range?.to) {
    let diff = dateLib.differenceInCalendarDays(range.to, range.from);
    max3 > 0 && diff > max3 ? range = { from: date, to: void 0 } : min3 > 1 && diff < min3 && (range = { from: date, to: void 0 });
  }
  return range;
}

// node_modules/react-day-picker/dist/esm/utils/rangeContainsDayOfWeek.js
function rangeContainsDayOfWeek(range, dayOfWeek, dateLib = defaultDateLib) {
  let dayOfWeekArr = Array.isArray(dayOfWeek) ? dayOfWeek : [dayOfWeek], date = range.from, totalDays = dateLib.differenceInCalendarDays(range.to, range.from), totalDaysLimit = Math.min(totalDays, 6);
  for (let i = 0; i <= totalDaysLimit; i++) {
    if (dayOfWeekArr.includes(date.getDay()))
      return !0;
    date = dateLib.addDays(date, 1);
  }
  return !1;
}

// node_modules/react-day-picker/dist/esm/utils/rangeOverlaps.js
function rangeOverlaps(rangeLeft, rangeRight, dateLib = defaultDateLib) {
  return rangeIncludesDate(rangeLeft, rangeRight.from, !1, dateLib) || rangeIncludesDate(rangeLeft, rangeRight.to, !1, dateLib) || rangeIncludesDate(rangeRight, rangeLeft.from, !1, dateLib) || rangeIncludesDate(rangeRight, rangeLeft.to, !1, dateLib);
}

// node_modules/react-day-picker/dist/esm/utils/rangeContainsModifiers.js
function rangeContainsModifiers(range, modifiers, dateLib = defaultDateLib) {
  let matchers = Array.isArray(modifiers) ? modifiers : [modifiers];
  if (matchers.filter((matcher) => typeof matcher != "function").some((matcher) => typeof matcher == "boolean" ? matcher : dateLib.isDate(matcher) ? rangeIncludesDate(range, matcher, !1, dateLib) : isDatesArray(matcher, dateLib) ? matcher.some((date) => rangeIncludesDate(range, date, !1, dateLib)) : isDateRange(matcher) ? matcher.from && matcher.to ? rangeOverlaps(range, { from: matcher.from, to: matcher.to }, dateLib) : !1 : isDayOfWeekType(matcher) ? rangeContainsDayOfWeek(range, matcher.dayOfWeek, dateLib) : isDateInterval(matcher) ? dateLib.isAfter(matcher.before, matcher.after) ? rangeOverlaps(range, {
    from: dateLib.addDays(matcher.after, 1),
    to: dateLib.addDays(matcher.before, -1)
  }, dateLib) : dateMatchModifiers(range.from, matcher, dateLib) || dateMatchModifiers(range.to, matcher, dateLib) : isDateAfterType(matcher) || isDateBeforeType(matcher) ? dateMatchModifiers(range.from, matcher, dateLib) || dateMatchModifiers(range.to, matcher, dateLib) : !1))
    return !0;
  let functionMatchers = matchers.filter((matcher) => typeof matcher == "function");
  if (functionMatchers.length) {
    let date = range.from, totalDays = dateLib.differenceInCalendarDays(range.to, range.from);
    for (let i = 0; i <= totalDays; i++) {
      if (functionMatchers.some((matcher) => matcher(date)))
        return !0;
      date = dateLib.addDays(date, 1);
    }
  }
  return !1;
}

// node_modules/react-day-picker/dist/esm/selection/useRange.js
function useRange(props, dateLib) {
  let { disabled, excludeDisabled, resetOnSelect, selected: initiallySelected, required, onSelect } = props, [internallySelected, setSelected] = useControlledValue(initiallySelected, onSelect ? initiallySelected : void 0), selected = onSelect ? initiallySelected : internallySelected;
  return {
    selected,
    select: (triggerDate, modifiers, e) => {
      let { min: min3, max: max3 } = props, newRange;
      if (triggerDate) {
        let selectedFrom = selected?.from, selectedTo = selected?.to, hasFullRange = !!selectedFrom && !!selectedTo, isClickingSingleDayRange = !!selectedFrom && !!selectedTo && dateLib.isSameDay(selectedFrom, selectedTo) && dateLib.isSameDay(triggerDate, selectedFrom);
        resetOnSelect && (hasFullRange || !selected?.from) ? !required && isClickingSingleDayRange ? newRange = void 0 : newRange = { from: triggerDate, to: void 0 } : newRange = addToRange(triggerDate, selected, min3, max3, required, dateLib);
      }
      return excludeDisabled && disabled && newRange?.from && newRange.to && rangeContainsModifiers({ from: newRange.from, to: newRange.to }, disabled, dateLib) && (newRange.from = triggerDate, newRange.to = void 0), onSelect || setSelected(newRange), onSelect?.(newRange, triggerDate, modifiers, e), newRange;
    },
    isSelected: (date) => selected && rangeIncludesDate(selected, date, !1, dateLib)
  };
}

// node_modules/react-day-picker/dist/esm/selection/useSingle.js
function useSingle(props, dateLib) {
  let { selected: initiallySelected, required, onSelect } = props, [internallySelected, setSelected] = useControlledValue(initiallySelected, onSelect ? initiallySelected : void 0), selected = onSelect ? initiallySelected : internallySelected, { isSameDay: isSameDay2 } = dateLib;
  return {
    selected,
    select: (triggerDate, modifiers, e) => {
      let newDate = triggerDate;
      return !required && selected && selected && isSameDay2(triggerDate, selected) && (newDate = void 0), onSelect || setSelected(newDate), onSelect?.(newDate, triggerDate, modifiers, e), newDate;
    },
    isSelected: (compareDate) => selected ? isSameDay2(selected, compareDate) : !1
  };
}

// node_modules/react-day-picker/dist/esm/useSelection.js
function useSelection(props, dateLib) {
  let single = useSingle(props, dateLib), multi = useMulti(props, dateLib), range = useRange(props, dateLib);
  switch (props.mode) {
    case "single":
      return single;
    case "multiple":
      return multi;
    case "range":
      return range;
    default:
      return;
  }
}

// node_modules/react-day-picker/dist/esm/utils/toTimeZone.js
function toTimeZone(date, timeZone) {
  return date instanceof TZDate && date.timeZone === timeZone ? date : new TZDate(date, timeZone);
}

// node_modules/react-day-picker/dist/esm/utils/convertMatchersToTimeZone.js
function toZoneNoon(date, timeZone, noonSafe) {
  if (!noonSafe)
    return toTimeZone(date, timeZone);
  let zoned = toTimeZone(date, timeZone), noonZoned = new TZDate(zoned.getFullYear(), zoned.getMonth(), zoned.getDate(), 12, 0, 0, timeZone);
  return new Date(noonZoned.getTime());
}
function convertMatcher(matcher, timeZone, noonSafe) {
  return typeof matcher == "boolean" || typeof matcher == "function" ? matcher : matcher instanceof Date ? toZoneNoon(matcher, timeZone, noonSafe) : Array.isArray(matcher) ? matcher.map((value) => value instanceof Date ? toZoneNoon(value, timeZone, noonSafe) : value) : isDateRange(matcher) ? {
    ...matcher,
    from: matcher.from ? toTimeZone(matcher.from, timeZone) : matcher.from,
    to: matcher.to ? toTimeZone(matcher.to, timeZone) : matcher.to
  } : isDateInterval(matcher) ? {
    before: toZoneNoon(matcher.before, timeZone, noonSafe),
    after: toZoneNoon(matcher.after, timeZone, noonSafe)
  } : isDateAfterType(matcher) ? {
    after: toZoneNoon(matcher.after, timeZone, noonSafe)
  } : isDateBeforeType(matcher) ? {
    before: toZoneNoon(matcher.before, timeZone, noonSafe)
  } : matcher;
}
function convertMatchersToTimeZone(matchers, timeZone, noonSafe) {
  return matchers && (Array.isArray(matchers) ? matchers.map((matcher) => convertMatcher(matcher, timeZone, noonSafe)) : convertMatcher(matchers, timeZone, noonSafe));
}

// node_modules/react-day-picker/dist/esm/DayPicker.js
function DayPicker(initialProps) {
  let props = initialProps, timeZone = props.timeZone;
  if (timeZone && (props = {
    ...initialProps,
    timeZone
  }, props.today && (props.today = toTimeZone(props.today, timeZone)), props.month && (props.month = toTimeZone(props.month, timeZone)), props.defaultMonth && (props.defaultMonth = toTimeZone(props.defaultMonth, timeZone)), props.startMonth && (props.startMonth = toTimeZone(props.startMonth, timeZone)), props.endMonth && (props.endMonth = toTimeZone(props.endMonth, timeZone)), props.mode === "single" && props.selected ? props.selected = toTimeZone(props.selected, timeZone) : props.mode === "multiple" && props.selected ? props.selected = props.selected?.map((date) => toTimeZone(date, timeZone)) : props.mode === "range" && props.selected && (props.selected = {
    from: props.selected.from ? toTimeZone(props.selected.from, timeZone) : props.selected.from,
    to: props.selected.to ? toTimeZone(props.selected.to, timeZone) : props.selected.to
  }), props.disabled !== void 0 && (props.disabled = convertMatchersToTimeZone(props.disabled, timeZone)), props.hidden !== void 0 && (props.hidden = convertMatchersToTimeZone(props.hidden, timeZone)), props.modifiers)) {
    let nextModifiers = {};
    Object.keys(props.modifiers).forEach((key) => {
      nextModifiers[key] = convertMatchersToTimeZone(props.modifiers?.[key], timeZone);
    }), props.modifiers = nextModifiers;
  }
  let { components, formatters: formatters2, labels, dateLib, locale, classNames } = (0, import_react35.useMemo)(() => {
    let locale2 = { ...enUS2, ...props.locale }, weekStartsOn = props.broadcastCalendar ? 1 : props.weekStartsOn, noonOverrides = props.noonSafe && props.timeZone ? createNoonOverrides(props.timeZone, {
      weekStartsOn,
      locale: locale2
    }) : void 0, overrides = props.dateLib && noonOverrides ? { ...noonOverrides, ...props.dateLib } : props.dateLib ?? noonOverrides, dateLib2 = new DateLib({
      locale: locale2,
      weekStartsOn,
      firstWeekContainsDate: props.firstWeekContainsDate,
      useAdditionalWeekYearTokens: props.useAdditionalWeekYearTokens,
      useAdditionalDayOfYearTokens: props.useAdditionalDayOfYearTokens,
      timeZone: props.timeZone,
      numerals: props.numerals
    }, overrides);
    return {
      dateLib: dateLib2,
      components: getComponents(props.components),
      formatters: getFormatters(props.formatters),
      labels: getLabels(props.labels, dateLib2.options),
      locale: locale2,
      classNames: { ...getDefaultClassNames(), ...props.classNames }
    };
  }, [
    props.locale,
    props.broadcastCalendar,
    props.weekStartsOn,
    props.firstWeekContainsDate,
    props.useAdditionalWeekYearTokens,
    props.useAdditionalDayOfYearTokens,
    props.timeZone,
    props.numerals,
    props.dateLib,
    props.noonSafe,
    props.components,
    props.formatters,
    props.labels,
    props.classNames
  ]);
  props.today || (props = { ...props, today: dateLib.today() });
  let { captionLayout, mode, navLayout, numberOfMonths = 1, onDayBlur, onDayClick, onDayFocus, onDayKeyDown, onDayMouseEnter, onDayMouseLeave, onNextClick, onPrevClick, showWeekNumber, styles } = props, { formatCaption: formatCaption2, formatDay: formatDay2, formatMonthDropdown: formatMonthDropdown2, formatWeekNumber: formatWeekNumber2, formatWeekNumberHeader: formatWeekNumberHeader2, formatWeekdayName: formatWeekdayName2, formatYearDropdown: formatYearDropdown2 } = formatters2, calendar = useCalendar(props, dateLib), { days, months, navStart, navEnd, previousMonth, nextMonth, goToMonth } = calendar, getModifiers = createGetModifiers(days, props, navStart, navEnd, dateLib), { isSelected, select, selected: selectedValue } = useSelection(props, dateLib) ?? {}, { blur, focused, isFocusTarget, moveFocus, setFocused } = useFocus(props, calendar, getModifiers, isSelected ?? (() => !1), dateLib), { labelDayButton: labelDayButton2, labelGridcell: labelGridcell2, labelGrid: labelGrid2, labelMonthDropdown: labelMonthDropdown2, labelNav: labelNav2, labelPrevious: labelPrevious2, labelNext: labelNext2, labelWeekday: labelWeekday2, labelWeekNumber: labelWeekNumber2, labelWeekNumberHeader: labelWeekNumberHeader2, labelYearDropdown: labelYearDropdown2 } = labels, weekdays = (0, import_react35.useMemo)(() => getWeekdays(dateLib, props.ISOWeek, props.broadcastCalendar, props.today), [dateLib, props.ISOWeek, props.broadcastCalendar, props.today]), isInteractive = mode !== void 0 || onDayClick !== void 0, handlePreviousClick = (0, import_react35.useCallback)(() => {
    previousMonth && (goToMonth(previousMonth), onPrevClick?.(previousMonth));
  }, [previousMonth, goToMonth, onPrevClick]), handleNextClick = (0, import_react35.useCallback)(() => {
    nextMonth && (goToMonth(nextMonth), onNextClick?.(nextMonth));
  }, [goToMonth, nextMonth, onNextClick]), handleDayClick = (0, import_react35.useCallback)((day, m) => (e) => {
    e.preventDefault(), e.stopPropagation(), setFocused(day), !m.disabled && (select?.(day.date, m, e), onDayClick?.(day.date, m, e));
  }, [select, onDayClick, setFocused]), handleDayFocus = (0, import_react35.useCallback)((day, m) => (e) => {
    setFocused(day), onDayFocus?.(day.date, m, e);
  }, [onDayFocus, setFocused]), handleDayBlur = (0, import_react35.useCallback)((day, m) => (e) => {
    blur(), onDayBlur?.(day.date, m, e);
  }, [blur, onDayBlur]), handleDayKeyDown = (0, import_react35.useCallback)((day, modifiers) => (e) => {
    let keyMap = {
      ArrowLeft: [
        e.shiftKey ? "month" : "day",
        props.dir === "rtl" ? "after" : "before"
      ],
      ArrowRight: [
        e.shiftKey ? "month" : "day",
        props.dir === "rtl" ? "before" : "after"
      ],
      ArrowDown: [e.shiftKey ? "year" : "week", "after"],
      ArrowUp: [e.shiftKey ? "year" : "week", "before"],
      PageUp: [e.shiftKey ? "year" : "month", "before"],
      PageDown: [e.shiftKey ? "year" : "month", "after"],
      Home: ["startOfWeek", "before"],
      End: ["endOfWeek", "after"]
    };
    if (keyMap[e.key]) {
      e.preventDefault(), e.stopPropagation();
      let [moveBy, moveDir] = keyMap[e.key];
      moveFocus(moveBy, moveDir);
    }
    onDayKeyDown?.(day.date, modifiers, e);
  }, [moveFocus, onDayKeyDown, props.dir]), handleDayMouseEnter = (0, import_react35.useCallback)((day, modifiers) => (e) => {
    onDayMouseEnter?.(day.date, modifiers, e);
  }, [onDayMouseEnter]), handleDayMouseLeave = (0, import_react35.useCallback)((day, modifiers) => (e) => {
    onDayMouseLeave?.(day.date, modifiers, e);
  }, [onDayMouseLeave]), handleMonthChange = (0, import_react35.useCallback)((date) => (e) => {
    let selectedMonth = Number(e.target.value), month = dateLib.setMonth(dateLib.startOfMonth(date), selectedMonth);
    goToMonth(month);
  }, [dateLib, goToMonth]), handleYearChange = (0, import_react35.useCallback)((date) => (e) => {
    let selectedYear = Number(e.target.value), month = dateLib.setYear(dateLib.startOfMonth(date), selectedYear);
    goToMonth(month);
  }, [dateLib, goToMonth]), { className, style } = (0, import_react35.useMemo)(() => ({
    className: [classNames[UI.Root], props.className].filter(Boolean).join(" "),
    style: { ...styles?.[UI.Root], ...props.style }
  }), [classNames, props.className, props.style, styles]), dataAttributes = getDataAttributes(props), rootElRef = (0, import_react35.useRef)(null);
  useAnimation(rootElRef, !!props.animate, {
    classNames,
    months,
    focused,
    dateLib
  });
  let contextValue = {
    dayPickerProps: props,
    selected: selectedValue,
    select,
    isSelected,
    months,
    nextMonth,
    previousMonth,
    goToMonth,
    getModifiers,
    components,
    classNames,
    styles,
    labels,
    formatters: formatters2
  };
  return import_react35.default.createElement(
    dayPickerContext.Provider,
    { value: contextValue },
    import_react35.default.createElement(
      components.Root,
      { rootRef: props.animate ? rootElRef : void 0, className, style, dir: props.dir, id: props.id, lang: props.lang ?? locale.code, nonce: props.nonce, title: props.title, role: props.role, "aria-label": props["aria-label"], "aria-labelledby": props["aria-labelledby"], ...dataAttributes },
      import_react35.default.createElement(
        components.Months,
        { className: classNames[UI.Months], style: styles?.[UI.Months] },
        !props.hideNavigation && !navLayout && import_react35.default.createElement(components.Nav, { "data-animated-nav": props.animate ? "true" : void 0, className: classNames[UI.Nav], style: styles?.[UI.Nav], "aria-label": labelNav2(), onPreviousClick: handlePreviousClick, onNextClick: handleNextClick, previousMonth, nextMonth }),
        months.map((calendarMonth, displayIndex) => import_react35.default.createElement(
          components.Month,
          {
            "data-animated-month": props.animate ? "true" : void 0,
            className: classNames[UI.Month],
            style: styles?.[UI.Month],
            // biome-ignore lint/suspicious/noArrayIndexKey: breaks animation
            key: displayIndex,
            displayIndex,
            calendarMonth
          },
          navLayout === "around" && !props.hideNavigation && displayIndex === 0 && import_react35.default.createElement(
            components.PreviousMonthButton,
            { type: "button", className: classNames[UI.PreviousMonthButton], tabIndex: previousMonth ? void 0 : -1, "aria-disabled": previousMonth ? void 0 : !0, "aria-label": labelPrevious2(previousMonth), onClick: handlePreviousClick, "data-animated-button": props.animate ? "true" : void 0 },
            import_react35.default.createElement(components.Chevron, { disabled: previousMonth ? void 0 : !0, className: classNames[UI.Chevron], orientation: props.dir === "rtl" ? "right" : "left" })
          ),
          import_react35.default.createElement(components.MonthCaption, { "data-animated-caption": props.animate ? "true" : void 0, className: classNames[UI.MonthCaption], style: styles?.[UI.MonthCaption], calendarMonth, displayIndex }, captionLayout?.startsWith("dropdown") ? import_react35.default.createElement(
            components.DropdownNav,
            { className: classNames[UI.Dropdowns], style: styles?.[UI.Dropdowns] },
            (() => {
              let monthControl = captionLayout === "dropdown" || captionLayout === "dropdown-months" ? import_react35.default.createElement(components.MonthsDropdown, { key: "month", className: classNames[UI.MonthsDropdown], "aria-label": labelMonthDropdown2(), classNames, components, disabled: !!props.disableNavigation, onChange: handleMonthChange(calendarMonth.date), options: getMonthOptions(calendarMonth.date, navStart, navEnd, formatters2, dateLib), style: styles?.[UI.Dropdown], value: dateLib.getMonth(calendarMonth.date) }) : import_react35.default.createElement("span", { key: "month" }, formatMonthDropdown2(calendarMonth.date, dateLib)), yearControl = captionLayout === "dropdown" || captionLayout === "dropdown-years" ? import_react35.default.createElement(components.YearsDropdown, { key: "year", className: classNames[UI.YearsDropdown], "aria-label": labelYearDropdown2(dateLib.options), classNames, components, disabled: !!props.disableNavigation, onChange: handleYearChange(calendarMonth.date), options: getYearOptions(navStart, navEnd, formatters2, dateLib, !!props.reverseYears), style: styles?.[UI.Dropdown], value: dateLib.getYear(calendarMonth.date) }) : import_react35.default.createElement("span", { key: "year" }, formatYearDropdown2(calendarMonth.date, dateLib));
              return dateLib.getMonthYearOrder() === "year-first" ? [yearControl, monthControl] : [monthControl, yearControl];
            })(),
            import_react35.default.createElement("span", { role: "status", "aria-live": "polite", style: {
              border: 0,
              clip: "rect(0 0 0 0)",
              height: "1px",
              margin: "-1px",
              overflow: "hidden",
              padding: 0,
              position: "absolute",
              width: "1px",
              whiteSpace: "nowrap",
              wordWrap: "normal"
            } }, formatCaption2(calendarMonth.date, dateLib.options, dateLib))
          ) : import_react35.default.createElement(components.CaptionLabel, { className: classNames[UI.CaptionLabel], role: "status", "aria-live": "polite" }, formatCaption2(calendarMonth.date, dateLib.options, dateLib))),
          navLayout === "around" && !props.hideNavigation && displayIndex === numberOfMonths - 1 && import_react35.default.createElement(
            components.NextMonthButton,
            { type: "button", className: classNames[UI.NextMonthButton], tabIndex: nextMonth ? void 0 : -1, "aria-disabled": nextMonth ? void 0 : !0, "aria-label": labelNext2(nextMonth), onClick: handleNextClick, "data-animated-button": props.animate ? "true" : void 0 },
            import_react35.default.createElement(components.Chevron, { disabled: nextMonth ? void 0 : !0, className: classNames[UI.Chevron], orientation: props.dir === "rtl" ? "left" : "right" })
          ),
          displayIndex === numberOfMonths - 1 && navLayout === "after" && !props.hideNavigation && import_react35.default.createElement(components.Nav, { "data-animated-nav": props.animate ? "true" : void 0, className: classNames[UI.Nav], style: styles?.[UI.Nav], "aria-label": labelNav2(), onPreviousClick: handlePreviousClick, onNextClick: handleNextClick, previousMonth, nextMonth }),
          import_react35.default.createElement(
            components.MonthGrid,
            { role: "grid", "aria-multiselectable": mode === "multiple" || mode === "range", "aria-label": labelGrid2(calendarMonth.date, dateLib.options, dateLib) || void 0, className: classNames[UI.MonthGrid], style: styles?.[UI.MonthGrid] },
            !props.hideWeekdays && import_react35.default.createElement(
              components.Weekdays,
              { "data-animated-weekdays": props.animate ? "true" : void 0, className: classNames[UI.Weekdays], style: styles?.[UI.Weekdays] },
              showWeekNumber && import_react35.default.createElement(components.WeekNumberHeader, { "aria-label": labelWeekNumberHeader2(dateLib.options), className: classNames[UI.WeekNumberHeader], style: styles?.[UI.WeekNumberHeader], scope: "col" }, formatWeekNumberHeader2()),
              weekdays.map((weekday) => import_react35.default.createElement(components.Weekday, { "aria-label": labelWeekday2(weekday, dateLib.options, dateLib), className: classNames[UI.Weekday], key: String(weekday), style: styles?.[UI.Weekday], scope: "col" }, formatWeekdayName2(weekday, dateLib.options, dateLib)))
            ),
            import_react35.default.createElement(components.Weeks, { "data-animated-weeks": props.animate ? "true" : void 0, className: classNames[UI.Weeks], style: styles?.[UI.Weeks] }, calendarMonth.weeks.map((week) => import_react35.default.createElement(
              components.Week,
              { className: classNames[UI.Week], key: week.weekNumber, style: styles?.[UI.Week], week },
              showWeekNumber && import_react35.default.createElement(components.WeekNumber, { week, style: styles?.[UI.WeekNumber], "aria-label": labelWeekNumber2(week.weekNumber, {
                locale
              }), className: classNames[UI.WeekNumber], scope: "row", role: "rowheader" }, formatWeekNumber2(week.weekNumber, dateLib)),
              week.days.map((day) => {
                let { date } = day, modifiers = getModifiers(day);
                if (modifiers[DayFlag.focused] = !modifiers.hidden && !!focused?.isEqualTo(day), modifiers[SelectionState.selected] = isSelected?.(date) || modifiers.selected, isDateRange(selectedValue)) {
                  let { from, to } = selectedValue;
                  modifiers[SelectionState.range_start] = !!(from && to && dateLib.isSameDay(date, from)), modifiers[SelectionState.range_end] = !!(from && to && dateLib.isSameDay(date, to)), modifiers[SelectionState.range_middle] = rangeIncludesDate(selectedValue, date, !0, dateLib);
                }
                let style2 = getStyleForModifiers(modifiers, styles, props.modifiersStyles), className2 = getClassNamesForModifiers(modifiers, classNames, props.modifiersClassNames), ariaLabel = !isInteractive && !modifiers.hidden ? labelGridcell2(date, modifiers, dateLib.options, dateLib) : void 0;
                return import_react35.default.createElement(components.Day, { key: "".concat(day.isoDate, "_").concat(day.displayMonthId), day, modifiers, className: className2.join(" "), style: style2, role: "gridcell", "aria-selected": modifiers.selected || void 0, "aria-label": ariaLabel, "data-day": day.isoDate, "data-month": day.outside ? day.dateMonthId : void 0, "data-selected": modifiers.selected || void 0, "data-disabled": modifiers.disabled || void 0, "data-hidden": modifiers.hidden || void 0, "data-outside": day.outside || void 0, "data-focused": modifiers.focused || void 0, "data-today": modifiers.today || void 0 }, !modifiers.hidden && isInteractive ? import_react35.default.createElement(components.DayButton, { className: classNames[UI.DayButton], style: styles?.[UI.DayButton], type: "button", day, modifiers, disabled: !modifiers.focused && modifiers.disabled || void 0, "aria-disabled": modifiers.focused && modifiers.disabled || void 0, tabIndex: isFocusTarget(day) ? 0 : -1, "aria-label": labelDayButton2(date, modifiers, dateLib.options, dateLib), onClick: handleDayClick(day, modifiers), onBlur: handleDayBlur(day, modifiers), onFocus: handleDayFocus(day, modifiers), onKeyDown: handleDayKeyDown(day, modifiers), onMouseEnter: handleDayMouseEnter(day, modifiers), onMouseLeave: handleDayMouseLeave(day, modifiers) }, formatDay2(date, dateLib.options, dateLib)) : !modifiers.hidden && formatDay2(day.date, dateLib.options, dateLib));
              })
            )))
          )
        ))
      ),
      props.footer && import_react35.default.createElement(components.Footer, { className: classNames[UI.Footer], style: styles?.[UI.Footer], role: "status", "aria-live": "polite" }, props.footer)
    )
  );
}

// node_modules/react-day-picker/dist/esm/locale/zh-CN.js
var zhCN2 = {
  ...zhCN,
  labels: {
    labelDayButton: (date, modifiers, options2, dateLib) => {
      let label = (dateLib ?? new DateLib(options2)).format(date, "PPPP");
      return modifiers.today && (label = "\u4ECA\u5929\uFF0C".concat(label)), modifiers.selected && (label = "".concat(label, "\uFF0C\u5DF2\u9009\u62E9")), label;
    },
    labelMonthDropdown: "\u9009\u62E9\u6708\u4EFD",
    labelNext: "\u524D\u5F80\u4E0B\u4E2A\u6708",
    labelPrevious: "\u524D\u5F80\u4E0A\u4E2A\u6708",
    labelWeekNumber: (weekNumber) => "\u7B2C ".concat(weekNumber, " \u5468"),
    labelYearDropdown: "\u9009\u62E9\u5E74\u4EFD",
    labelGrid: (date, options2, dateLib) => (dateLib ?? new DateLib(options2)).formatMonthYear(date),
    labelGridcell: (date, modifiers, options2, dateLib) => {
      let label = (dateLib ?? new DateLib(options2)).format(date, "PPPP");
      return modifiers?.today && (label = "\u4ECA\u5929\uFF0C".concat(label)), label;
    },
    labelNav: "\u5BFC\u822A\u680F",
    labelWeekNumberHeader: "\u5468\u6570",
    labelWeekday: (date, options2, dateLib) => (dateLib ?? new DateLib(options2)).format(date, "cccc")
  }
};

// packages/dsh-health/dsh/nutrition-view.js
var React65 = __toESM(require("react"), 1);

// packages/dsh-health/dsh/progress.js
function finite(value) {
  if (value == null || value === "") return null;
  let number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}
function progressValue(actual, target) {
  let amount = finite(actual), goal = finite(target);
  if (amount === null || goal === null || goal === 0) return { ratio: null, percent: null, over: !1 };
  let percent = Math.round(amount / goal * 100);
  return { ratio: Math.min(1, amount / goal), percent, over: amount > goal };
}
function nutrientProgress(actual, target) {
  let comparator = target?.comparator || "target", threshold = finite(comparator === "range" ? target?.lower : comparator === "max" ? target?.upper ?? target?.value : target?.value ?? target?.lower ?? target), targetText = threshold === null ? "" : String(threshold);
  comparator === "min" && targetText && (targetText = "\u81F3\u5C11 ".concat(targetText)), comparator === "max" && targetText && (targetText = "\u4E0A\u9650 ".concat(targetText)), comparator === "range" && targetText && (targetText = "".concat(targetText, "\u2013").concat(target.upper));
  let progress = progressValue(actual, threshold), upper = finite(target?.upper);
  return { ...progress, actual: finite(actual), target: threshold, targetText, over: comparator === "min" ? !1 : comparator === "range" ? upper !== null && finite(actual) !== null && Number(actual) > upper : progress.over };
}

// packages/dsh-health/dsh/nutrition-view.js
var h3 = React65.createElement, list = (value) => Array.isArray(value) ? value : [], NUTRIENTS = [
  ["energy_kcal", "\u80FD\u91CF", "kcal"],
  ["protein_g", "\u86CB\u767D\u8D28", "g"],
  ["carbohydrate_g", "\u78B3\u6C34\u5316\u5408\u7269", "g"],
  ["fat_g", "\u8102\u80AA", "g"],
  ["fiber_g", "\u81B3\u98DF\u7EA4\u7EF4", "g"],
  ["sodium_mg", "\u94A0", "mg"]
], MEALS = { breakfast: "\u65E9\u9910", lunch: "\u5348\u9910", dinner: "\u665A\u9910", snack: "\u52A0\u9910" };
function NutrientCard({ metric: [key, label, unit], summary }) {
  let actual = summary.known?.[key], progress = nutrientProgress(actual, summary.targets?.[key]), incomplete = list(summary.missing?.[key]).length > 0 || list(summary.excludedItems).length > 0, target = progress.targetText?.replace("\u81F3\u5C11 ", "\u2265").replace("\u4E0A\u9650 ", "\u2264"), description = "".concat(incomplete ? "\u90E8\u5206\u8425\u517B\u672A\u8BB0\u5F55\uFF1B\u5DF2\u77E5\u6444\u5165 " : "\u6444\u5165 ").concat(actual ?? "\u672A\u8BB0\u5F55", " ").concat(unit).concat(target ? " / ".concat(target, " ").concat(unit) : "").concat(progress.over ? " \xB7 \u8D85\u51FA\u76EE\u6807" : "");
  return h3(
    "div",
    { className: "dshp-health-nutrient-card", title: description },
    h3("span", { className: "dshp-health-muted" }, label),
    h3(
      "div",
      { className: "dshp-health-nutrient-number" },
      h3("span", { className: "dshp-health-nutrient-actual" }, h3("strong", null, actual ?? "\u2014"), h3("small", null, unit)),
      target ? h3("small", { className: "dshp-health-nutrient-goal" }, "/ ".concat(target, " ").concat(unit)) : null
    ),
    h3(
      "div",
      {
        className: "dshp-health-progress-track",
        "data-incomplete": incomplete,
        ...progress.ratio === null ? { "aria-hidden": !0 } : { role: "progressbar", "aria-label": "".concat(label, "\u6444\u5165\u8FDB\u5EA6"), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(progress.ratio * 100), "aria-valuetext": "".concat(description, " \xB7 ").concat(progress.percent, "%") }
      },
      progress.ratio !== null ? h3("span", { style: { width: "".concat(progress.ratio * 100, "%") } }) : null
    )
  );
}
function MealRow({ meal, planned }) {
  let state = planned ? "\u8BA1\u5212" : meal.evidence?.basis === "inferred" ? "\u5F85\u786E\u8BA4" : null;
  return h3(
    "div",
    { className: "dshp-health-meal-row", title: meal.note || void 0 },
    h3("svg", { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": !0 }, h3("path", { d: "M3 10h18a9 9 0 0 1-18 0Zm4-7v4m5-5v5m5-4v4M8 21h8" })),
    h3("strong", null, MEALS[meal.mealType] || "\u9910\u98DF", state ? h3("small", null, state) : null),
    h3(
      "div",
      null,
      meal.name ? h3("b", null, meal.name) : null,
      h3("p", null, list(meal.items).map((item, i) => h3(React65.Fragment, { key: item.id || i }, i ? " \xB7 " : "", h3("span", { title: [item.note, item.estimated ? "\u8425\u517B\u4E3A\u4F30\u7B97" : null].filter(Boolean).join("\uFF1B") || void 0 }, "".concat(item.name).concat(item.quantity != null ? " ".concat(item.quantity, " ").concat(item.unit || "") : "").concat(item.status === "not_consumed" ? "\uFF08\u672A\u98DF\u7528\uFF09" : ""))))),
      meal.evidence?.basis === "inferred" ? h3("small", null, meal.evidence.reason) : null
    )
  );
}
function FoodNutrition({ item, meal, planned, energyTotal }) {
  let state = planned ? "\u8BA1\u5212" : meal.evidence?.basis === "inferred" ? "\u5F85\u786E\u8BA4" : item.status === "not_consumed" ? "\u672A\u98DF\u7528" : item.nutritionExcluded ? "\u672A\u8BA1\u5165" : null, energy = item.nutrients?.energy_kcal, share = !state && energy != null && Number.isFinite(Number(energy)) && Number(energy) >= 0 && Number(energyTotal) > 0 ? Number(energy) / Number(energyTotal) * 100 : null;
  return h3(
    "article",
    { className: "dshp-health-food" },
    h3(
      "div",
      { className: "dshp-health-food-heading" },
      h3("strong", null, item.name),
      state ? h3("small", { className: "dshp-health-food-status", title: item.nutritionExcluded || "\u672A\u8BA1\u5165\u5F53\u65E5\u8425\u517B\u5C0F\u8BA1" }, state) : null,
      item.estimated ? h3("small", { className: "dshp-health-food-estimate", "aria-label": "\u8425\u517B\u4F30\u7B97", title: "\u8425\u517B\u4F30\u7B97" }, "\u2248") : null,
      h3("span", { className: "dshp-health-food-quantity" }, item.quantity != null ? "".concat(item.quantity, " ").concat(item.unit || "") : "\u7528\u91CF\u672A\u8BB0\u5F55")
    ),
    h3("div", { className: "dshp-health-food-table-wrap" }, h3(
      "table",
      { className: "dshp-health-food-table", "aria-label": "".concat(item.name, "\u8425\u517B\u6210\u5206") },
      h3("thead", null, h3("tr", null, NUTRIENTS.map(([key, label, unit]) => h3("th", { key, scope: "col" }, "".concat(label, " "), h3("small", null, unit))))),
      h3("tbody", null, h3("tr", null, NUTRIENTS.map(([key]) => h3(
        "td",
        { key },
        h3("strong", null, item.nutritionExcluded ? "\u672A\u8BA1" : item.nutrients?.[key] ?? "\u2014"),
        key === "energy_kcal" && share !== null ? h3("small", { className: "dshp-health-food-share", "aria-label": "\u5360\u5F53\u65E5\u5DF2\u77E5\u80FD\u91CF ".concat(share.toFixed(1), "%") }, " ".concat(share.toFixed(1), "%")) : null
      ))))
    ))
  );
}
function NutritionHelp() {
  return h3(dist_exports5.Provider, { delayDuration: 150 }, h3(
    dist_exports5.Root,
    null,
    h3(dist_exports5.Trigger, { asChild: !0 }, h3("button", { type: "button", className: "dshp-health-nutrition-help", "aria-label": "\u8425\u517B\u660E\u7EC6\u8BF4\u660E" }, h3(HugeiconsIcon, { icon: HelpCircleIcon, size: 15, strokeWidth: 1.7, "aria-hidden": !0 }))),
    h3(dist_exports5.Portal, null, h3(dist_exports5.Content, { className: "dshp-health-nutrition-tooltip", side: "top", sideOffset: 6 }, "\u8425\u517B\u503C\u5BF9\u5E94\u53F3\u4E0A\u89D2\u6240\u5217\u7528\u91CF\uFF1B\u2014 \u8868\u793A\u672A\u8BB0\u5F55\uFF0C\u4E0D\u4EE3\u8868 0\u3002\u2248 \u8868\u793A\u8425\u517B\u4F30\u7B97\u3002\u80FD\u91CF\u65C1\u7684\u767E\u5206\u6BD4\u4E3A\u8BE5\u98DF\u7269\u5360\u5F53\u65E5\u5DF2\u77E5\u80FD\u91CF\u5C0F\u8BA1\u7684\u6BD4\u4F8B\uFF1B\u672A\u8BA1\u5165\u7684\u98DF\u7269\u4E0D\u663E\u793A\u5360\u6BD4\u3002"))
  ));
}
function NutritionDetails({ meals = {} }) {
  let summary = meals.summary || {}, intakes = list(meals.intakes), pending = list(meals.plans).filter((plan) => !intakes.some((meal) => meal.planId === plan.id));
  return h3(
    "div",
    { className: "dshp-health-nutrition" },
    h3(
      "section",
      { className: "dshp-health-detail-section" },
      h3("h3", null, "\u8425\u517B\u6444\u5165", summary.estimatedItems > 0 ? h3("small", { className: "dshp-health-estimate", title: "\u8425\u517B\u5305\u542B\u4F30\u7B97", "aria-label": "\u8425\u517B\u5305\u542B\u4F30\u7B97" }, " \u2248") : null),
      h3("div", { className: "dshp-health-nutrient-grid" }, NUTRIENTS.map((metric) => h3(NutrientCard, { key: metric[0], metric, summary })))
    ),
    h3(
      "section",
      { className: "dshp-health-detail-section" },
      h3("h3", null, "\u9910\u6B21\u6982\u89C8"),
      h3("div", { className: "dshp-health-meals" }, intakes.map((meal, i) => h3(MealRow, { key: meal.id || i, meal })), pending.map((meal, i) => h3(MealRow, { key: meal.id || "plan-".concat(i), meal, planned: !0 }))),
      !intakes.length && !pending.length ? h3("p", { className: "dshp-health-muted" }, "\u6682\u65E0\u996E\u98DF\u8BB0\u5F55") : null
    ),
    intakes.length || pending.length ? h3(
      "section",
      { className: "dshp-health-detail-section" },
      h3("h3", { className: "dshp-health-food-title" }, "\u98DF\u7269\u8425\u517B\u660E\u7EC6", h3(NutritionHelp)),
      h3(
        "div",
        { className: "dshp-health-food-scroll", role: "region", "aria-label": "\u98DF\u7269\u8425\u517B\u660E\u7EC6", tabIndex: 0 },
        intakes.map((meal, i) => h3(React65.Fragment, { key: meal.id || i }, list(meal.items).map((item, j) => h3(FoodNutrition, { key: item.id || j, item, meal, energyTotal: summary.known?.energy_kcal })))),
        pending.map((meal, i) => h3(React65.Fragment, { key: meal.id || "plan-".concat(i) }, list(meal.items).map((item, j) => h3(FoodNutrition, { key: item.id || j, item, meal, planned: !0 }))))
      )
    ) : null,
    summary.inferredCount > 0 ? h3("p", { className: "dshp-health-muted" }, "".concat(summary.inferredCount, " \u9910\u5F85\u786E\u8BA4\uFF0C\u672A\u8BA1\u5165\u5C0F\u8BA1")) : null
  );
}
function BodyDetails({ body = {} }) {
  if (!list(body.measurements).length) return null;
  let fields = [["weight_kg", "\u4F53\u91CD", "kg"], ["height_cm", "\u8EAB\u9AD8", "cm"], ["body_fat_pct", "\u4F53\u8102\u7387", "%"], ["skeletal_muscle_kg", "\u9AA8\u9ABC\u808C", "kg"], ["bmr_kcal_day", "\u57FA\u7840\u4EE3\u8C22", "kcal/\u5929"]];
  return h3("section", { className: "dshp-health-body-summary", "aria-label": "\u8EAB\u4F53\u8BB0\u5F55" }, h3("h3", null, "\u8EAB\u4F53\u8BB0\u5F55"), list(body.measurements).map((entry, i) => h3("p", { key: entry.id || i }, fields.filter(([key]) => entry.values?.[key] != null).map(([key, label, unit]) => "".concat(label, " ").concat(entry.values[key], " ").concat(unit)).join(" \xB7 "), entry.note ? " \xB7 ".concat(entry.note) : "")));
}

// packages/dsh-health/dsh/training-view.js
var React66 = __toESM(require("react"), 1);

// packages/dsh-health/dsh/training.js
var BODY_PARTS = ["\u80F8", "\u80A9", "\u80CC", "\u81C2", "\u817F", "\u6838\u5FC3", "\u6709\u6C27"];
function setCount(set) {
  return set.count === void 0 ? 1 : set.count;
}
function trainingTotals(records) {
  let completedSets = 0, knownSets = 0, unknownSets = !1, bodyParts = /* @__PURE__ */ new Set(), active = records.filter((x) => !["rest", "skipped"].includes(x.status));
  active.some((record) => !record.items.length) && (unknownSets = !0);
  for (let record of active) for (let item of record.items) {
    for (let part of item.bodyParts ?? []) bodyParts.add(part);
    item.sets.length || (unknownSets = !0);
    for (let set of item.sets) {
      let count3 = setCount(set);
      if (count3 == null) {
        unknownSets = !0;
        continue;
      }
      knownSets += count3, set.status === "completed" && (completedSets += count3);
    }
  }
  return { knownSets, completedSets, unknownSets, bodyParts: BODY_PARTS.filter((part) => bodyParts.has(part)) };
}
function repsText(set) {
  let value = set.reps != null ? String(set.reps) : set.repsMin != null ? "".concat(set.repsMin, "\u2013").concat(set.repsMax) : "\u672A\u8BB0\u5F55";
  return "".concat(set.repsBasis === "per_side" ? "\u6BCF\u4FA7 " : "").concat(value);
}
function weightText(set) {
  if (set.weightMode === "bodyweight") return "\u81EA\u91CD";
  if (set.weightKg == null) return "\u672A\u8BB0\u5F55";
  let prefix = set.weightMode === "per_side" ? "\u6BCF\u4FA7 " : set.weightMode === "assisted" ? "\u8F85\u52A9 " : "";
  return "".concat(prefix).concat(set.weightKg, " kg");
}
function trainingEnergyTotals(records) {
  let confirmed = records.filter((record) => record.evidence?.basis !== "inferred"), active = confirmed.filter((record) => ["completed", "in_progress"].includes(record.status)), lower = 0, upper = 0, estimatedSessions = 0;
  for (let record of active) {
    let estimate = record.energyEstimate;
    if (estimate) {
      estimatedSessions++;
      for (let segment of estimate.segments) {
        let rate = (Number(segment.met) - 1) * Number(estimate.weightKg) / 60;
        lower += rate * Number(segment.minutesMin), upper += rate * Number(segment.minutesMax);
      }
    }
  }
  let knownZero = confirmed.length > 0 && active.length === 0 && confirmed.every((record) => ["rest", "skipped"].includes(record.status));
  return {
    method: "met_net",
    kcalMin: estimatedSessions || knownZero ? Math.round(lower) : null,
    kcalMax: estimatedSessions || knownZero ? Math.round(upper) : null,
    estimatedSessions,
    missingSessions: active.length - estimatedSessions,
    inferredSessions: records.length - confirmed.length
  };
}

// packages/dsh-health/dsh/training-view.js
var h4 = React66.createElement, list2 = (value) => Array.isArray(value) ? value : [];
function displayParts(item) {
  return list2(item.bodyParts).length ? item.bodyParts : [["\u817F", /深蹲|腿举|腿屈伸|腿弯举/], ["\u80A9", /三角肌|推肩|侧平举|蝴蝶机后束/], ["\u80F8", /卧推|夹胸/], ["\u80CC", /高位下拉|划船|引体向上|直臂下压/], ["\u81C2", /二头|三头|弯举/]].filter(([, pattern]) => pattern.test(item.name)).map(([part]) => part);
}
function doseText(item) {
  let groups = /* @__PURE__ */ new Map();
  for (let set of list2(item.sets)) {
    let detail = [
      set.reps != null || set.repsMin != null ? "".concat(repsText(set), " \u6B21") : null,
      weightText(set) === "\u672A\u8BB0\u5F55" ? null : weightText(set),
      set.note || null
    ].filter(Boolean).join(" \xB7 "), count3 = setCount(set), prior = groups.get(detail);
    groups.set(detail, prior === null || count3 === null ? null : (prior || 0) + count3);
  }
  return [...groups].map(([detail, count3]) => "".concat(count3 ?? "\u2014", " \u7EC4").concat(detail ? " \xD7 ".concat(detail) : "")).join(" / ") || (item.minutes != null ? "".concat(item.minutes, " \u5206\u949F") : "\u7EC4\u6570\u672A\u8BB0\u5F55");
}
function exerciseRows(plans, sessions) {
  let actual = sessions.flatMap((record) => list2(record.items).map((item) => ({ item, record }))), planned = plans.flatMap((record) => list2(record.items).map((item) => ({ item, record }))), matches = (a, b) => a.item.exerciseId && b.item.exerciseId ? a.item.exerciseId === b.item.exerciseId : a.item.name === b.item.name, used = /* @__PURE__ */ new Set();
  return [...planned.map((plan) => {
    let candidates = actual.filter((entry) => matches(entry, plan) && entry.record.evidence?.basis !== "inferred"), match3 = candidates.length === 1 && planned.filter((entry) => matches(entry, plan)).length === 1 ? candidates[0] : null;
    return match3 && used.add(match3), match3 ? { ...match3, planItem: plan.item } : { ...plan, planned: !0 };
  }), ...actual.filter((entry) => !used.has(entry))];
}
function ExerciseRow({ item, record, planned, planItem }) {
  let inferred = record.evidence?.basis === "inferred", totals = trainingTotals([{ ...record, items: [item] }]), completed = planned || inferred ? null : totals.completedSets, planTotal = planItem ? trainingTotals([{ status: "planned", items: [planItem] }]) : null, count3 = planTotal?.knownSets ?? totals.knownSets, unknown = totals.unknownSets || planTotal?.unknownSets;
  return h4(
    "li",
    { className: "dshp-health-action-row" },
    h4(
      "div",
      { className: "dshp-health-action-description" },
      h4("strong", { title: item.note || void 0 }, item.name),
      h4("div", { className: "dshp-health-action-parts", "aria-label": "\u8BAD\u7EC3\u90E8\u4F4D" }, displayParts(item).map((part) => h4("span", { key: part }, h4(BodyPartIcon, { part, size: 18 }), part))),
      h4("div", { className: "dshp-health-dose" }, doseText(planItem || item)),
      item.minutes != null && list2(item.sets).length ? h4("small", null, "".concat(item.minutes, " \u5206\u949F")) : null
    ),
    h4(
      "div",
      { className: "dshp-health-completion" },
      completed !== null && count3 > 0 && count3 <= 12 ? h4("div", { className: "dshp-health-set-dots", "aria-hidden": !0 }, Array.from({ length: count3 }, (_, i) => h4("i", { key: i, "data-complete": i < completed }))) : null,
      h4("span", null, inferred ? "\u5F85\u786E\u8BA4" : planned ? "\u8BA1\u5212 \xB7 \u672A\u8BB0\u5F55" : record.status === "skipped" ? "\u672A\u7EC3" : "".concat(completed).concat(totals.unknownSets ? " + ?" : "", " / ").concat(unknown ? "\u2014" : count3, " \u7EC4")),
      planItem && doseText(planItem) !== doseText(item) ? h4("small", null, doseText(item)) : null
    )
  );
}
function TrainingEnergy({ sessions }) {
  let energy = trainingEnergyTotals(sessions), partial = energy.missingSessions > 0 || energy.inferredSessions > 0, value = energy.kcalMin === null ? "\u5F85\u4F30\u7B97" : "".concat(energy.kcalMin).concat(energy.kcalMax !== energy.kcalMin ? "\u2013".concat(energy.kcalMax) : ""), details = sessions.filter((record) => record.evidence?.basis !== "inferred" && ["completed", "in_progress"].includes(record.status) && record.energyEstimate).map((record) => {
    let estimate = record.energyEstimate;
    return "".concat(estimate.weightKg, " kg\uFF08").concat(estimate.weightDate, "\uFF0C").concat(estimate.weightSource, "\uFF09\uFF1B") + estimate.segments.map((segment) => "".concat(segment.activity, "\uFF1A").concat(segment.minutesMin, "\u2013").concat(segment.minutesMax, " \u5206\u949F\uFF08").concat(segment.durationBasis === "estimated" ? "\u4F30\u7B97" : "\u5B9E\u62A5", "\uFF09\uFF0C").concat(segment.met, " MET\uFF0C").concat(segment.metSource).concat(segment.assumptions ? "\uFF1B".concat(segment.assumptions) : "")).join("\uFF1B");
  });
  return h4(
    "div",
    { className: "dshp-health-training-energy", "aria-label": "\u8BAD\u7EC3\u6D88\u8017" },
    h4("div", { className: "dshp-health-energy-value" }, energy.estimatedSessions ? h4("span", null, "\u2248 ") : null, h4("strong", null, value), energy.kcalMin !== null ? h4("span", null, " kcal") : null),
    h4(
      "small",
      { className: "dshp-health-energy-label" },
      partial && energy.kcalMin !== null ? "\u8BAD\u7EC3\u6D88\u8017 \xB7 \u90E8\u5206\u5DF2\u77E5" : "\u8BAD\u7EC3\u6D88\u8017",
      h4(dist_exports5.Provider, { delayDuration: 150 }, h4(
        dist_exports5.Root,
        null,
        h4(dist_exports5.Trigger, { asChild: !0 }, h4("button", { type: "button", className: "dshp-health-nutrition-help", "aria-label": "\u8BAD\u7EC3\u6D88\u8017\u4F30\u7B97\u4F9D\u636E" }, h4(HugeiconsIcon, { icon: HelpCircleIcon, size: 15, "aria-hidden": !0 }))),
        h4(dist_exports5.Portal, null, h4(
          dist_exports5.Content,
          { className: "dshp-health-nutrition-tooltip", side: "top", sideOffset: 6 },
          "\u6309 (MET \u2212 1) \xD7 \u4F53\u91CD kg \xD7 \u65F6\u957F\u5206\u949F / 60 \u4F30\u7B97\u8BAD\u7EC3\u51C0\u6D88\u8017\uFF0C\u6263\u9664\u540C\u4E00\u65F6\u6BB5\u7684\u9759\u606F\u6D88\u8017\uFF0C\u4E0D\u7B49\u4E8E\u5168\u5929\u603B\u6D88\u8017\u3002\u533A\u95F4\u4EC5\u53CD\u6620\u65F6\u957F\u8303\u56F4\uFF0C\u4E0D\u662F\u7CBE\u5BC6\u6D4B\u91CF\u3002\u7F3A\u5C11\u53EF\u9760\u4F53\u91CD\u6216\u65F6\u957F\u4F9D\u636E\u65F6\u5F85\u4F30\u7B97\u3002",
          energy.missingSessions ? h4("p", null, "".concat(energy.missingSessions, " \u573A\u8BAD\u7EC3\u5F85\u4F30\u7B97\u3002")) : null,
          energy.inferredSessions ? h4("p", null, "".concat(energy.inferredSessions, " \u573A\u8BAD\u7EC3\u5F85\u786E\u8BA4\uFF0C\u672A\u8BA1\u5165\u3002")) : null,
          details.map((detail, i) => h4("p", { key: i }, detail))
        ))
      ))
    )
  );
}
function TrainingDetails({ training = {} }) {
  let sessions = list2(training.sessions), plans = list2(training.plans), confirmed = sessions.filter((record) => record.evidence?.basis !== "inferred"), totals = trainingTotals(confirmed), parts = [...new Set([...plans, ...confirmed].filter((record) => !["rest", "skipped"].includes(record.status)).flatMap((record) => list2(record.items).flatMap(displayParts)))], exercises = confirmed.filter((record) => !["rest", "skipped"].includes(record.status)).flatMap((record) => list2(record.items)), notes = [...new Set([...plans, ...sessions].map((record) => record.note).filter(Boolean))], summary = training.summary || {};
  return h4(
    "div",
    { className: "dshp-health-training-detail" },
    h4(
      "section",
      { className: "dshp-health-detail-section" },
      h4("h3", null, "\u8BAD\u7EC3\u6458\u8981"),
      h4(
        "div",
        { className: "dshp-health-training-stats" },
        h4("div", null, h4("strong", null, summary.completedSets ?? totals.completedSets), h4("span", null, " \u7EC4"), h4("small", null, totals.unknownSets || summary.unknownSets ? "\u5B8C\u6210\u7EC4\u6570 \xB7 \u90E8\u5206\u672A\u8BB0" : "\u5B8C\u6210\u7EC4\u6570")),
        h4("div", null, h4("strong", null, exercises.length), h4("span", null, " \u4E2A\u52A8\u4F5C"), h4("small", null, "\u52A8\u4F5C\u6570\u91CF")),
        h4(TrainingEnergy, { sessions })
      ),
      summary.status === "rest" ? h4("p", { className: "dshp-health-muted" }, "\u4F11\u606F\u65E5") : null
    ),
    h4(
      "section",
      { className: "dshp-health-detail-section" },
      h4("h3", null, "\u953B\u70BC\u90E8\u4F4D"),
      h4("div", { className: "dshp-health-parts", role: "group", "aria-label": "\u953B\u70BC\u90E8\u4F4D" }, BODY_PARTS.map((part) => h4("span", { key: part, role: "checkbox", "aria-readonly": !0, "aria-checked": parts.includes(part) }, h4(BodyPartIcon, { part }), part)))
    ),
    h4(
      "section",
      { className: "dshp-health-detail-section" },
      h4("h3", null, "\u52A8\u4F5C\u5217\u8868"),
      h4("ul", { className: "dshp-health-actions" }, exerciseRows(plans, sessions).map((row, i) => h4(ExerciseRow, { key: "".concat(row.record.id || i, "-").concat(row.item.id || i), ...row }))),
      !plans.length && !sessions.length ? h4("p", { className: "dshp-health-muted" }, "\u6682\u65E0\u8BAD\u7EC3\u8BB0\u5F55") : null
    ),
    notes.length ? h4("section", { className: "dshp-health-detail-section" }, h4("h3", null, "\u8BAD\u7EC3\u5907\u6CE8"), h4("div", { className: "dshp-health-note" }, notes.join(" \xB7 "))) : null
  );
}

// packages/dsh-health/dsh/styles.js
var CSS2 = '\n.dshp-health{\n  --health-panel:var(--sdsh-panel-surface,var(--dsw-alias-bg-layer-1,#fff));\n  --health-soft:var(--sdsh-inset-surface,var(--dsw-alias-bg-layer-2,#f4f7fc));\n  --health-text:var(--dsw-alias-label-primary,#172747);\n  --health-secondary:var(--dsw-alias-label-secondary,#52617a);\n  --health-muted:var(--dsw-alias-label-tertiary,#8490a4);\n  --health-border:var(--dsw-alias-border-l1,#dbe4f2);\n  --health-accent:var(--dsw-alias-state-business-primary,#3b76f6);\n  --health-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));--health-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));\n  --health-danger:var(--dsw-alias-state-danger-primary,#b33b3b);\n  width:100%;height:100%;min-height:0;display:flex;flex-direction:column;overflow:hidden;\n  box-sizing:border-box;color:var(--health-text);\n  font:14px/1.55 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)\n}\n:is(.dshp-health,.dshp-health-dialog,.dshp-health-side-dialog,.dshp-health-select-content,.dshp-health-date-popover),:is(.dshp-health,.dshp-health-dialog,.dshp-health-side-dialog,.dshp-health-select-content,.dshp-health-date-popover) *{box-sizing:border-box}\n.dshp-health :where(button),.dshp-health-dialog :where(button),.dshp-health-side-dialog :where(button){font:inherit;cursor:pointer;white-space:nowrap}\n.dshp-health button:disabled,.dshp-health-dialog button:disabled,.dshp-health-side-dialog button:disabled{cursor:not-allowed;opacity:.48}\n.dshp-health :focus-visible,.dshp-health-dialog :focus-visible,.dshp-health-side-dialog :focus-visible,.dshp-health-select-content :focus-visible{outline:2px solid var(--health-accent,#3b76f6);outline-offset:2px}\n/* The day panel only receives focus and never draws a ring: Chromium marks the focused element focus-visible on any key press. */\n.dshp-health-dialog:focus-visible{outline:none}\n.dshp-health-toolbar{--health-toolbar-gutter:20px;justify-content:space-between;gap:20px;padding-inline:max(var(--health-toolbar-gutter),var(--dsh-frame-leading-clearance,0px)) var(--health-toolbar-gutter)}\n.dshp-health-month-label{margin:0 4px 0 0;font-size:14px;font-weight:600;line-height:20px;white-space:nowrap}\n.dshp-health-toolbar .dshp-health-month-nav button{height:var(--vora-band-control,28px)}\n.dshp-health-toolbar .dshp-health-month-nav button:not(.dshp-health-today){width:var(--vora-band-control,28px)}\n.dshp-health-month-nav,.dshp-health-day-navigation{display:flex;align-items:center;gap:8px}\n.dshp-health-month-nav button,.dshp-health-day-navigation button,.dshp-health-close{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;padding:0;border:1px solid var(--health-border);background:var(--health-panel);color:var(--health-text);box-shadow:none;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));line-height:1;transition:background-color 150ms,box-shadow 80ms cubic-bezier(.16,1,.3,1)}\n.dshp-health-month-nav button:active:not(:disabled),.dshp-health-day-navigation button:active:not(:disabled),.dshp-health-close:active:not(:disabled){box-shadow:inset 0 0 0 1px var(--health-panel)}\n.dshp-health-month-nav .dshp-health-today{width:auto;padding:0 12px;border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));font-size:13px;font-weight:500}\n.dshp-health-month-nav button:hover,.dshp-health-day-navigation button:hover{background:var(--health-hover)}\n.dshp-health-calendar-surface{flex:1;min-height:0;overflow:auto;padding:16px 24px 20px}\n.dshp-health-month{height:100%;min-height:460px;display:flex;flex-direction:column;position:relative}\n.dshp-health-calendar,.dshp-health-calendar .rdp-months,.dshp-health-calendar .rdp-month{height:100%;min-height:0}\n.dshp-health-calendar{flex:1}\n.dshp-health-calendar .rdp-month_grid{display:flex;flex-direction:column;height:100%;width:100%;border-collapse:collapse;border:0;table-layout:fixed}\n.dshp-health-calendar thead{display:block;flex:none}\n.dshp-health-calendar .rdp-weekdays,.dshp-health-calendar .rdp-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr))}\n.dshp-health-calendar .rdp-weekday{padding:0 10px 10px;border:0;background:none;text-align:right;font-weight:400;font-size:13px;color:var(--health-secondary)}\n.dshp-health-calendar .rdp-weekday:first-child,.dshp-health-calendar .rdp-weekday:last-child{color:var(--health-muted)}\n.dshp-health-calendar .rdp-weeks{flex:1;display:grid;grid-template-rows:repeat(6,minmax(0,1fr));min-height:0}\n.dshp-health-calendar .rdp-day{display:block;min-width:0;padding:0;border:0;border-top:1px solid var(--health-border);border-right:1px solid var(--health-border)}\n.dshp-health-calendar .rdp-day:last-child{border-right:0}\n.dshp-health-calendar .rdp-day:first-child,.dshp-health-calendar .rdp-day:last-child{background:color-mix(in srgb,var(--health-text) 2%,transparent)}\n.dshp-health-day{width:100%;height:100%;min-width:0;position:relative;display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:7px 8px;border:0;border-radius:0;background:transparent;text-align:left;color:var(--health-text);overflow:hidden}\n.dshp-health-day:hover{background:var(--health-hover)}\n.dshp-health-day[data-selected=true]{background:var(--health-selected)}\n.dshp-health-day[data-outside=true]{color:var(--health-muted)}\n.dshp-health-day[data-outside=true]>span{opacity:.45}\n.dshp-health .dshp-health-day:focus-visible{outline:2px solid var(--health-accent);outline-offset:-2px}\n.dshp-health-date-line{display:flex;align-items:center;justify-content:space-between;gap:3px;min-height:26px;margin-bottom:3px}\n.dshp-health-lunar{font-size:12px;color:var(--health-secondary)}\n.dshp-health-day-number{display:inline-flex;align-items:center;justify-content:center;font-size:16px;line-height:26px;min-width:26px;height:26px;font-weight:500;font-variant-numeric:tabular-nums}\n.dshp-health-day[data-today=true] .dshp-health-day-number{background:var(--health-accent);color:white;border-radius:50%}\n.dshp-health-day-meter{display:flex;align-items:center;gap:6px;font-size:11px;color:var(--health-secondary);white-space:nowrap;min-height:17px}\n.dshp-health-day-meter i{display:block;flex:1;height:4px;border-radius:2px;background:var(--health-border);overflow:hidden}\n.dshp-health-training-meter small{flex:none;font-size:10px;font-variant-numeric:tabular-nums;color:var(--health-secondary)}\n.dshp-health-day-meter i{min-width:8px}\n.dshp-health-day-meter b{display:block;height:100%;background:var(--health-accent);border-radius:inherit}\n.dshp-health-day-rest,.dshp-health-day-state{font-size:11px;color:var(--health-secondary);line-height:17px}\n.dshp-health-body-dot{position:absolute;right:9px;bottom:8px;width:5px;height:5px;border-radius:50%;background:var(--health-accent)}\n.dshp-health-unknown{position:absolute;left:9px;bottom:4px;color:var(--health-muted);font-size:13px}\n.dshp-health-month-error,.dshp-health-loading{padding:8px;margin:0;color:var(--health-secondary);font-size:12px}\n.dshp-health-month-error button{margin-left:8px;border:0;color:var(--health-accent);background:none}\n.dshp-health-dialog-overlay{position:fixed;inset:0;z-index:1000;background:var(--sdsh-scrim,var(--dsw-alias-bg-mask-1,rgb(0 0 0 / 40%)));-webkit-backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));animation:dshp-health-fade 250ms cubic-bezier(.16,1,.3,1)}\n\n.dshp-health-dialog,.dshp-health-side-dialog{\n  --health-panel:var(--dsw-alias-bg-layer-1,#fff);--health-soft:var(--dsw-alias-bg-layer-2,#f4f7fc);\n  --health-text:var(--dsw-alias-label-primary,#172747);--health-secondary:var(--dsw-alias-label-secondary,#52617a);\n  --health-muted:var(--dsw-alias-label-tertiary,#8490a4);--health-border:var(--dsw-alias-border-l1,#dbe4f2);\n  --health-accent:var(--dsw-alias-state-business-primary,#3b76f6);--health-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));--health-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));\n  position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:1001;\n  background:var(--health-panel);color:var(--health-text);border:1px solid var(--health-border);border-radius:12px;\n  box-shadow:var(--sdsh-float-shadow,var(--dsw-elevation-prominent,0 12px 32px rgb(0 0 0 / 18%)));animation:dshp-health-pop 250ms cubic-bezier(.16,1,.3,1);font:14px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)\n}\n@keyframes dshp-health-fade{from{opacity:0}}@keyframes dshp-health-pop{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}\n.dshp-health-dialog{width:min(1180px,calc(100% - 32px));max-height:calc(100% - 32px);display:flex;flex-direction:column;overflow:hidden}\n.dshp-health-side-dialog{width:min(520px,calc(100vw - 36px));max-height:calc(100dvh - 36px);overflow:auto;padding:18px 22px}\n.dshp-health-dialog-header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 20px 10px}\n.dshp-health-dialog-header h2{font-size:18px;line-height:26px;margin:0;font-weight:600}\n.dshp-health-day-navigation h2{white-space:nowrap}\n.dshp-health-close:hover{background:var(--health-hover)}\n.dshp-health-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}\n\n.dshp-health-dialog-scroll{overflow:auto;min-height:0;padding:0 18px 18px;overscroll-behavior:contain}\n.dshp-health-detail-columns{display:grid;grid-template-columns:minmax(0,1.06fr) minmax(0,1fr);gap:14px;align-items:stretch}\n.dshp-health-detail-panel{min-width:0;padding:20px;border:1px solid var(--health-border);border-radius:12px;background:color-mix(in srgb,var(--health-soft) 35%,var(--health-panel))}\n.dshp-health-detail-section{padding:16px 0;border-top:1px solid var(--health-border)}\n.dshp-health-detail-section:first-child{padding-top:0;border-top:0}\n.dshp-health-detail-section:last-child{padding-bottom:0}\n.dshp-health-detail-section h3,.dshp-health-body-summary h3{font-size:14px;line-height:22px;margin:0 0 10px;font-weight:600}\n.dshp-health-training-stats{display:grid;grid-template-columns:1fr 1fr 2fr;padding:0 0 2px}\n.dshp-health-training-stats>div{min-width:0}\n.dshp-health-training-stats>div+div{border-left:1px solid var(--health-border);padding-left:16px}\n.dshp-health-training-stats strong{font-size:34px;font-weight:600;line-height:1.2;font-variant-numeric:tabular-nums}\n.dshp-health-training-stats small{display:block;color:var(--health-secondary);font-size:12px;margin-top:3px}\n.dshp-health-training-energy{container-type:inline-size}\n.dshp-health-training-stats .dshp-health-energy-value strong{font-size:clamp(16px,17cqi,34px)}\n.dshp-health-energy-value{white-space:nowrap;font-variant-numeric:tabular-nums}\n.dshp-health-training-stats .dshp-health-energy-label{display:flex;align-items:center;gap:4px}\n@media(max-width:760px){.dshp-health-training-stats strong{font-size:22px}.dshp-health-training-stats>div+div{padding-left:8px}.dshp-health-training-stats span{font-size:11px}.dshp-health-training-stats small{font-size:10px}}\n\n\n.dshp-health-parts{display:flex;gap:6px;flex-wrap:wrap}\n.dshp-health-parts>span{flex:1;min-width:40px;text-align:center;padding:6px 8px;border:1px solid var(--health-border);border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:var(--health-soft);color:var(--health-secondary);font-size:12px}\n.dshp-health-parts>span[aria-checked=true]{background:var(--health-selected);color:var(--health-text);font-weight:500}\n.dshp-health-parts>span{display:flex;align-items:center;justify-content:center;gap:4px;white-space:nowrap}\n.dshp-health-parts svg,.dshp-health-action-parts svg{flex:none}\n.dshp-health-action-parts{display:inline-flex;gap:6px;margin-left:8px;vertical-align:middle}\n.dshp-health-action-parts>span{display:inline-flex;align-items:center;gap:3px;color:var(--health-accent);font-size:11px;white-space:nowrap}\n.dshp-health-actions{display:grid;gap:8px;margin:0;padding:0;list-style:none}\n.dshp-health-action-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft)}\n.dshp-health-action-description{min-width:0;overflow-wrap:anywhere}\n.dshp-health-action-description>strong{font-size:14px;font-weight:600}\n.dshp-health-dose{font-size:12px;color:var(--health-secondary);margin-top:3px}\n.dshp-health-action-description small{display:block;color:var(--health-muted);font-size:11px;margin-top:3px}\n.dshp-health-completion{flex:none;text-align:right;color:var(--health-secondary);font-size:12px;font-variant-numeric:tabular-nums}\n.dshp-health-set-dots{display:flex;gap:6px;flex-wrap:wrap;max-width:114px;justify-content:flex-end;margin-bottom:6px}\n.dshp-health-set-dots i{width:12px;height:12px;border-radius:50%;border:1px solid var(--health-border)}\n.dshp-health-set-dots i[data-complete=true]{background:var(--health-accent);border-color:var(--health-accent)}\n.dshp-health-nutrient-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}\n.dshp-health-nutrient-card{min-width:0;border:1px solid var(--health-border);border-radius:8px;padding:10px;background:var(--health-soft)}\n.dshp-health-nutrient-number{display:flex;align-items:baseline;gap:5px;margin-top:5px;font-variant-numeric:tabular-nums}\n.dshp-health-nutrient-actual{white-space:nowrap;display:inline-flex;align-items:baseline;gap:2px}\n.dshp-health-nutrient-number strong{font-size:18px;line-height:1.2;font-weight:600}\n.dshp-health-nutrient-number small{color:var(--health-secondary);font-size:11px;white-space:nowrap}\n.dshp-health-progress-track{height:4px;border-radius:9999px;background:var(--health-border);margin-top:10px;overflow:hidden;width:100%}\n.dshp-health-progress-track>span{display:block;height:100%;border-radius:inherit;background:var(--health-accent)}\n.dshp-health-progress-track[data-incomplete=true]>span{background:var(--health-muted)}\n.dshp-health-completion small{display:block;font-size:10px;max-width:140px;white-space:normal}\n.dshp-health-estimate{font-weight:400;color:var(--health-muted)}\n.dshp-health-meals{border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft);overflow:hidden}\n.dshp-health-meals:empty{display:none}\n.dshp-health-meal-row{display:grid;grid-template-columns:24px 42px minmax(0,1fr);align-items:center;gap:10px;padding:12px}\n.dshp-health-meal-row+.dshp-health-meal-row{border-top:1px solid var(--health-border)}\n.dshp-health-meal-row svg{color:var(--health-accent)}\n.dshp-health-meal-row>strong{font-size:12px;font-weight:600}.dshp-health-meal-row small{display:block;font-size:11px;color:var(--health-muted);font-weight:400}\n.dshp-health-meal-row>div{font-size:12px;color:var(--health-secondary);overflow-wrap:anywhere}.dshp-health-meal-row p{margin:0;line-height:1.7}\n.dshp-health-food-title{display:flex;align-items:center;gap:6px}\n.dshp-health-nutrition-help{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:50%;background:none;color:var(--health-muted);cursor:help}\n.dshp-health-nutrition-help:hover{color:var(--health-text);background:var(--health-hover)}\n.dshp-health-nutrition-help:focus-visible{outline:2px solid var(--health-accent);outline-offset:2px}\n.dshp-health-nutrition-tooltip{z-index:1100;max-width:min(320px,calc(100vw - 24px));padding:6px 10px;border-radius:8px;background:var(--dsw-alias-tooltip-bg,#2e3440);color:var(--dsw-static-neutral-bluish-00,#fff);font:12px/18px var(--dsw-font-family,sans-serif);box-shadow:0 4px 16px rgb(0 0 0 / 15%)}\n.dshp-health-food-scroll{max-height:300px;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable;border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft)}\n.dshp-health-food{padding:9px 10px;min-width:0}\n.dshp-health-food+.dshp-health-food{border-top:1px solid var(--health-border)}\n.dshp-health-food-heading{display:flex;align-items:baseline;gap:6px;font-size:12px;margin-bottom:7px}\n.dshp-health-food-heading>strong{font-weight:600;overflow-wrap:anywhere}\n.dshp-health-food-quantity{margin-left:auto;flex:none;font-weight:600;font-variant-numeric:tabular-nums}\n.dshp-health-food-status,.dshp-health-food-estimate{flex:none;font-size:10px;color:var(--health-secondary)}\n.dshp-health-food-table-wrap{overflow-x:auto}\n.dshp-health-food-table{width:100%;min-width:340px;table-layout:auto;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;text-align:left}\n.dshp-health-food-table th{font-size:10px;font-weight:400;color:var(--health-secondary);padding:0 8px 3px 0;white-space:nowrap}\n.dshp-health-food-table th small{display:inline;font:inherit;color:var(--health-muted)}\n.dshp-health-food-table td{padding:0 8px 0 0;white-space:nowrap}\n.dshp-health-food-table th:last-child,.dshp-health-food-table td:last-child{padding-right:0}\n.dshp-health-food-table td strong{font-weight:600}\n.dshp-health-food-table td:first-child strong{color:var(--health-text)}\n.dshp-health-food-share{margin-left:4px;font-size:9px;color:var(--health-secondary)}\n.dshp-health-note{padding:10px 12px;border:1px solid var(--health-border);border-radius:8px;background:var(--health-soft);color:var(--health-secondary);font-size:12px;overflow-wrap:anywhere}\n.dshp-health-note p{margin:0}.dshp-health-note p+p{margin-top:5px}\n.dshp-health-muted{font-size:12px;color:var(--health-muted)}\n.dshp-health-body-summary{margin-top:14px;padding:14px 20px;border:1px solid var(--health-border);border-radius:12px;font-size:12px;color:var(--health-secondary)}\n.dshp-health-body-summary p{margin:4px 0}\n.dshp-health-error{color:var(--health-danger);padding:12px}.dshp-health-error button{margin-left:12px}\n@media(max-width:440px){.dshp-health-nutrient-grid{grid-template-columns:1fr}}\n@media(max-width:760px){\n .dshp-health-calendar-surface{padding:12px}.dshp-health-toolbar{--health-toolbar-gutter:12px;gap:8px}.dshp-health-month-nav{gap:5px}.dshp-health-month-nav .dshp-health-today{padding:0 12px}\n .dshp-health-day{padding:5px 3px;gap:3px}.dshp-health-calendar .rdp-weekday{padding-right:6px;font-size:11px}.dshp-health-day-number{font-size:12px;min-width:22px;height:22px;line-height:22px}.dshp-health-lunar{font-size:10px}.dshp-health-date-line{flex-wrap:wrap;justify-content:flex-end;gap:1px}.dshp-health-lunar{margin-right:auto}.dshp-health-day-meter{font-size:10px;gap:3px}.dshp-health-month{min-height:420px}\n .dshp-health-dialog{width:calc(100% - 20px);max-height:calc(100% - 20px)}.dshp-health-dialog-header{padding:8px 10px}.dshp-health-dialog-scroll{padding:0 10px 10px}.dshp-health-detail-columns{grid-template-columns:1fr;gap:10px}.dshp-health-detail-panel{padding:16px}.dshp-health-parts{gap:4px}.dshp-health-parts>span{flex:1 0 60px;min-width:60px;padding:6px 4px}.dshp-health-action-row{gap:8px}.dshp-health-set-dots{max-width:80px;gap:4px}.dshp-health-set-dots i{width:10px;height:10px}\n}\n@media(prefers-reduced-motion:reduce){.dshp-health *,.dshp-health-dialog *{scroll-behavior:auto!important;animation:none!important;transition:none!important}}\n@media(prefers-reduced-motion:reduce){.dshp-health-dialog-overlay,.dshp-health-dialog,.dshp-health-side-dialog{animation:none}}\n';

// packages/dsh-health/dsh/client.source.js
var h5 = React67.createElement, CHANNEL = "/dsh-health", CSS_ID = "@dsh-plugins/dsh-health/client.css", WEEKDAYS = ["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"], inject = [];
function pad(value) {
  return String(value).padStart(2, "0");
}
function isoDate(date) {
  return "".concat(date.getFullYear(), "-").concat(pad(date.getMonth() + 1), "-").concat(pad(date.getDate()));
}
function dateAt(value) {
  let [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}
function shiftDate(value, days) {
  let date = dateAt(value);
  return date.setDate(date.getDate() + days), isoDate(date);
}
function monthKey(date) {
  return "".concat(date.getFullYear(), "-").concat(pad(date.getMonth() + 1));
}
function shiftMonth(key, offset4) {
  let [year, month] = key.split("-").map(Number);
  return monthKey(new Date(year, month - 1 + offset4, 1));
}
function calendarRange(key) {
  let first = dateAt("".concat(key, "-01")), from = shiftDate(isoDate(first), -first.getDay());
  return { from: from < "1900-01-01" ? "1900-01-01" : from, to: shiftDate(from, 41) > "2199-12-31" ? "2199-12-31" : shiftDate(from, 41) };
}
var lunarFormatter = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", { month: "long", day: "numeric" });
function lunarLabel(date) {
  let parts = lunarFormatter.formatToParts(date), day = Number(parts.find((part) => part.type === "day")?.value);
  return day === 1 ? parts.find((part) => part.type === "month")?.value || "" : day === 10 ? "\u521D\u5341" : day === 20 ? "\u4E8C\u5341" : day === 30 ? "\u4E09\u5341" : "".concat(day < 10 ? "\u521D" : day < 20 ? "\u5341" : "\u5EFF").concat("\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u4E03\u516B\u4E5D"[(day - 1) % 10]);
}
function monthLabel(key) {
  let [year, month] = key.split("-");
  return "".concat(year, "\u5E74").concat(Number(month), "\u6708");
}
function dayLabel(value) {
  let date = dateAt(value);
  return "".concat(date.getMonth() + 1, "\u6708").concat(date.getDate(), "\u65E5 ").concat(WEEKDAYS[(date.getDay() + 6) % 7]);
}
function finiteNumber(value) {
  if (value == null || value === "") return null;
  let number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function clampRatio(value) {
  let n = finiteNumber(value);
  return n === null ? null : Math.max(0, Math.min(1, n));
}
function array(value) {
  return Array.isArray(value) ? value : [];
}
function button(label, onClick, extra = {}) {
  return h5("button", { type: "button", onClick, ...extra }, label);
}
function NavIcon() {
  return h5(
    "svg",
    { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": !0 },
    h5("path", { d: "M3 12h4l2-5 4 10 2-5h6" }),
    h5("path", { d: "M12 21c-5-3-9-6-9-11a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 5-4 8-9 11Z" })
  );
}
function trainingMetric(training, scale) {
  if (!training) return null;
  let planned = finiteNumber(training.plannedSets), completed = finiteNumber(training.completedSets), unknown = training.unknownSets || completed === null;
  return !(planned > 0) && !(completed > 0) && !training.sessionCount || training.status === "rest" && !(completed > 0) ? null : planned > 0 ? {
    label: "".concat(completed ?? "\u2014").concat(training.unknownSets ? "+" : "", "/").concat(planned, "\u7EC4"),
    ratio: completed === null ? null : clampRatio(completed / planned),
    description: "\u8BAD\u7EC3\uFF1A\u5DF2\u5B8C\u6210".concat(unknown ? "\u5DF2\u77E5 " : "").concat(completed ?? "\u672A\u77E5", "\u7EC4\uFF0C\u8BA1\u5212 ").concat(planned, " \u7EC4").concat(training.unknownSets ? "\uFF0C\u53E6\u6709\u7EC4\u6570\u672A\u8BB0" : ""),
    planned: !0
  } : {
    label: unknown && !completed ? "\u7EC4\u6570\u672A\u8BB0" : "".concat(completed).concat(unknown ? "+" : "", "\u7EC4"),
    ratio: completed === null || !(scale > 0) ? null : clampRatio(completed / scale),
    description: "\u8BAD\u7EC3\u5BB9\u91CF\uFF1A".concat(unknown ? "\u5DF2\u77E5 " : "").concat(completed ?? "\u672A\u77E5", "\u7EC4").concat(training.unknownSets ? "\uFF0C\u53E6\u6709\u7EC4\u6570\u672A\u8BB0" : "", "\uFF1B\u6761\u957F\u6309\u5F53\u524D\u53EF\u89C1\u65E5\u671F\u6700\u591A ").concat(scale, " \u7EC4\u6BD4\u8F83\uFF0C\u4E0D\u4EE3\u8868\u76EE\u6807\u5B8C\u6210\u7387"),
    planned: !1
  };
}
function nutritionProgress(nutrition) {
  if (!nutrition) return null;
  let provided = finiteNumber(nutrition.progress);
  if (Object.hasOwn(nutrition, "progress")) return provided === null ? null : clampRatio(provided > 1 ? provided / 100 : provided);
  let known = nutrition.known || nutrition.actual || {}, targets = nutrition.targets || {}, ratios = ["protein_g", "carbohydrate_g"].map((key) => {
    let target = finiteNumber(targets[key]?.value ?? targets[key]), actual = finiteNumber(known[key]);
    return target && target > 0 && actual !== null ? clampRatio(actual / target) : null;
  }).filter((value) => value !== null);
  return ratios.length ? ratios.reduce((sum, value) => sum + value, 0) / ratios.length : null;
}
var CalendarData = React67.createContext({ days: /* @__PURE__ */ new Map(), maxSets: 0 });
function CalendarDay2(props) {
  let date = isoDate(props.day.date), { days, maxSets } = React67.useContext(CalendarData), day = days.get(date), training = day?.training, nutrition = day?.nutrition, t = trainingMetric(training, maxSets), n = nutritionProgress(nutrition), rest = training?.status === "rest", body = day?.body?.hasMeasurement || day?.body?.measurementCount > 0, lunar = lunarLabel(props.day.date);
  return h5(
    DayButton,
    {
      ...props,
      className: "dshp-health-day",
      "data-date": date,
      "data-today": props.modifiers.today,
      "data-outside": props.modifiers.outside,
      "data-selected": props.modifiers.selected,
      "aria-label": "".concat(props["aria-label"], "\uFF0C\u519C\u5386").concat(lunar).concat(rest ? "\uFF0C\u4F11\u606F\u65E5" : "").concat(t ? "\uFF0C".concat(t.description) : "").concat(body ? "\uFF0C\u6709\u8EAB\u4F53\u6D4B\u91CF" : "")
    },
    h5("span", { className: "dshp-health-date-line" }, h5("span", { className: "dshp-health-lunar" }, lunar), h5("span", { className: "dshp-health-day-number" }, props.day.date.getDate() === 1 ? "".concat(props.day.date.getMonth() + 1, "\u67081\u65E5") : props.day.date.getDate())),
    rest ? h5("span", { className: "dshp-health-day-rest" }, "\u4F11\u606F") : null,
    !t && !rest && training?.status === "skipped" ? h5("span", { className: "dshp-health-day-state" }, "\u672A\u7EC3") : null,
    training?.inferredCount ? h5("span", { className: "dshp-health-day-state" }, "\u8BAD\u7EC3\u5F85\u5BA1") : null,
    t ? h5(
      "span",
      { className: "dshp-health-day-meter dshp-health-training-meter", title: t.description, role: t.planned && t.ratio !== null ? "progressbar" : "img", "aria-label": t.description, ...t.planned && t.ratio !== null ? { "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(t.ratio * 100) } : {} },
      h5("span", null, "\u8BAD\u7EC3"),
      h5("i", { "aria-hidden": !0 }, h5("b", { style: { width: "".concat((t.ratio ?? 0) * 100, "%") } })),
      h5("small", null, t.label)
    ) : null,
    n !== null ? h5("span", { className: "dshp-health-day-meter", title: nutrition?.status === "incomplete" ? "\u5DF2\u77E5\u6444\u5165\u8FDB\u5EA6\uFF0C\u53E6\u6709\u8425\u517B\u672A\u8BA1" : "\u5DF2\u8BB0\u5F55\u6444\u5165\u8FDB\u5EA6" }, h5("span", null, "\u996E\u98DF"), h5("i", null, h5("b", { style: { width: "".concat(n * 100, "%") } }))) : null,
    n === null && nutrition?.intakeCount ? h5("span", { className: "dshp-health-day-state" }, "\u5DF2\u8BB0\u996E\u98DF") : null,
    nutrition?.inferredCount ? h5("span", { className: "dshp-health-day-state" }, "\u996E\u98DF\u5F85\u5BA1") : nutrition?.pendingPlanCount ? h5("span", { className: "dshp-health-day-state" }, "\u5F85\u6838\u9910\u98DF") : null,
    body ? h5("span", { className: "dshp-health-body-dot", title: "\u6709\u8EAB\u4F53\u6D4B\u91CF" }) : null,
    nutrition?.status === "incomplete" ? h5("span", { className: "dshp-health-unknown", title: "\u5DF2\u77E5\u6444\u5165\u4E4B\u5916\uFF0C\u8FD8\u6709\u672A\u77E5\u6216\u4E3B\u52A8\u672A\u8BA1\u7684\u8425\u517B" }, "\u223C") : null
  );
}
function CalendarMonth2({ month, days, selectedDate, onOpen, onMonth, retry, loading, error }) {
  let calendarData = React67.useMemo(() => ({ days: new Map(array(days).map((day) => [day.date, day])), maxSets: Math.max(0, ...array(days).map((day) => finiteNumber(day.training?.completedSets) ?? 0)) }), [days]);
  return h5(
    "section",
    { className: "dshp-health-month", "data-health-month": month, "aria-label": "".concat(monthLabel(month), "\u65E5\u5386"), "aria-busy": loading },
    h5(CalendarData.Provider, { value: calendarData }, h5(DayPicker, {
      mode: "single",
      required: !0,
      month: dateAt("".concat(month, "-01")),
      onMonthChange: (date) => onMonth(monthKey(date)),
      selected: selectedDate ? dateAt(selectedDate) : void 0,
      onSelect: (date, _day, _modifiers, event) => {
        date && onOpen(isoDate(date), event);
      },
      locale: zhCN2,
      weekStartsOn: 0,
      showOutsideDays: !0,
      fixedWeeks: !0,
      hideNavigation: !0,
      startMonth: dateAt("1900-01-01"),
      endMonth: dateAt("2199-12-01"),
      disabled: [{ before: dateAt("1900-01-01") }, { after: dateAt("2199-12-31") }],
      components: { DayButton: CalendarDay2 },
      className: "dshp-health-calendar",
      classNames: { month_caption: "dshp-health-sr-only" },
      formatters: { formatWeekdayName: (date) => ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"][date.getDay()] }
    })),
    error ? h5("div", { className: "dshp-health-month-error", role: "alert" }, "\u8BB0\u5F55\u52A0\u8F7D\u5931\u8D25\u3002", button("\u91CD\u8BD5", retry)) : null,
    loading ? h5("p", { className: "dshp-health-loading", role: "status" }, "\u6B63\u5728\u8BFB\u53D6\u8BB0\u5F55\u2026") : null
  );
}
function DayDialog({ container, date, detail, loading, error, onClose, onDate, onReload, openedByKeyboard, onRestoreFocus }) {
  return h5(
    dist_exports.Root,
    { modal: !1, open: !!date, onOpenChange: (open) => {
      open || onClose();
    } },
    h5(
      dist_exports.Portal,
      { container },
      date ? h5("div", { className: "dshp-health-dialog-overlay", "aria-hidden": !0 }) : null,
      h5(
        dist_exports.Content,
        { className: "dshp-health-dialog", "aria-describedby": void 0, onInteractOutside: (event) => event.preventDefault(), onOpenAutoFocus: (event) => {
          openedByKeyboard || (event.preventDefault(), event.currentTarget.focus({ preventScroll: !0 }));
        }, onCloseAutoFocus: (event) => {
          event.preventDefault(), onRestoreFocus();
        } },
        h5(dist_exports.Title, { className: "dshp-health-sr-only" }, "\u8BAD\u7EC3\u4E0E\u996E\u98DF\u8BE6\u60C5"),
        h5(
          "div",
          { className: "dshp-health-dialog-header" },
          h5("div", { className: "dshp-health-day-navigation" }, button(h5(Icon, { name: "left" }), () => onDate(shiftDate(date, -1)), { "aria-label": "\u524D\u4E00\u5929" }), h5("time", { dateTime: date }, date ? "".concat(date.slice(0, 4), "\u5E74").concat(dayLabel(date)) : ""), button(h5(Icon, { name: "right" }), () => onDate(shiftDate(date, 1)), { "aria-label": "\u540E\u4E00\u5929" })),
          button(h5(Icon, { name: "close" }), onClose, { className: "dshp-health-close", "aria-label": "\u5173\u95ED\u65E5\u671F\u8BE6\u60C5" })
        ),
        h5(
          "div",
          { className: "dshp-health-dialog-scroll" },
          loading ? h5("p", { role: "status", className: "dshp-health-loading" }, "\u6B63\u5728\u8BFB\u53D6\u2026") : error && !detail ? h5("div", { role: "alert", className: "dshp-health-error" }, error, button("\u91CD\u8BD5", onReload)) : h5(
            React67.Fragment,
            null,
            error ? h5("div", { role: "alert", className: "dshp-health-error" }, "\u6682\u672A\u540C\u6B65\u6700\u65B0\u8BB0\u5F55\uFF1A", error, button("\u91CD\u8BD5", onReload)) : null,
            h5(
              "div",
              { className: "dshp-health-detail-columns" },
              h5("section", { className: "dshp-health-detail-panel", "aria-label": "\u8BAD\u7EC3\u8BE6\u60C5" }, h5(TrainingDetails, { training: detail?.training })),
              h5("section", { className: "dshp-health-detail-panel", "aria-label": "\u996E\u98DF\u8BE6\u60C5" }, h5(NutritionDetails, { meals: detail?.meals }))
            ),
            h5(BodyDetails, { body: detail?.body })
          )
        )
      )
    )
  );
}
function HealthApp({ active, call, watchChanges }) {
  let [visibleMonth, setVisibleMonth] = React67.useState(() => monthKey(/* @__PURE__ */ new Date())), [monthData, setMonthData] = React67.useState({ month: "", days: [], loading: !0, error: "" }), [reload, setReload] = React67.useState(0), [selectedDate, setSelectedDate] = React67.useState(null), [detail, setDetail] = React67.useState(null), [dayLoading, setDayLoading] = React67.useState(!1), [dayError, setDayError] = React67.useState(""), surface = React67.useRef(null), calendar = React67.useRef(null), openedDate = React67.useRef(null), openedByKeyboard = React67.useRef(!1);
  React67.useEffect(() => {
    if (active)
      return setMonthData((previous) => previous.month === visibleMonth ? previous : { month: visibleMonth, days: [], loading: !0, error: "" }), watchChanges({
        readVersion: (signal) => call("changes/version", {}, signal).then((value) => value.cursor),
        refresh: async (signal) => {
          let [range, day] = await Promise.all([
            call("calendar/range", calendarRange(visibleMonth), signal),
            selectedDate ? call("day/get", { date: selectedDate }, signal) : null
          ]);
          signal.throwIfAborted(), setMonthData({ month: visibleMonth, days: array(range?.days), loading: !1, error: "" }), selectedDate && (setDetail(day), setDayLoading(!1), setDayError(""));
        },
        onError: (error) => {
          setMonthData((previous) => ({ ...previous, loading: !1, error: error.message || "\u52A0\u8F7D\u5931\u8D25" })), selectedDate && (setDayError(error.message || "\u8BB0\u5F55\u8BFB\u53D6\u5931\u8D25"), setDayLoading(!1));
        }
      });
  }, [active, visibleMonth, selectedDate, reload, call, watchChanges]);
  function changeMonth(key) {
    key >= "1900-01" && key <= "2199-12" && setVisibleMonth(key);
  }
  function openDate(date) {
    !date || date < "1900-01-01" || date > "2199-12-31" || (changeMonth(date.slice(0, 7)), openedDate.current = date, setSelectedDate(date), setDetail(null), setDayLoading(!0), setDayError(""));
  }
  function closeDate() {
    setSelectedDate(null);
  }
  function restoreFocus() {
    calendar.current?.querySelector('[data-date="'.concat(openedDate.current, '"]'))?.focus({ preventScroll: !0, focusVisible: openedByKeyboard.current });
  }
  return h5(
    "main",
    { ref: surface, className: "dshp-health", "data-dshp-health": !0, "data-dshp-ui-effect": "glass", "aria-label": "\u5065\u8EAB\u996E\u98DF" },
    h5(
      "header",
      { className: "dshp-health-toolbar", "data-window-drag": !0, "data-vora-band": !0, inert: selectedDate ? "" : void 0 },
      h5("h1", { "data-vora-band-title": !0 }, "\u5065\u8EAB\u996E\u98DF"),
      h5(
        "div",
        { className: "dshp-health-month-nav" },
        h5("h2", { className: "dshp-health-month-label", "aria-live": "polite" }, monthLabel(visibleMonth)),
        button(h5(Icon, { name: "left" }), () => changeMonth(shiftMonth(visibleMonth, -1)), { "aria-label": "\u4E0A\u4E00\u6708", disabled: visibleMonth === "1900-01" }),
        button("\u4ECA\u5929", () => {
          changeMonth(monthKey(/* @__PURE__ */ new Date())), setReload((value) => value + 1);
        }, { className: "dshp-health-today" }),
        button(h5(Icon, { name: "right" }), () => changeMonth(shiftMonth(visibleMonth, 1)), { "aria-label": "\u4E0B\u4E00\u6708", disabled: visibleMonth === "2199-12" })
      )
    ),
    h5("div", { className: "dshp-health-calendar-surface", "data-vora-stage-panel": !0, inert: selectedDate ? "" : void 0, ref: calendar }, h5(CalendarMonth2, { month: visibleMonth, days: monthData.month === visibleMonth ? monthData.days : [], loading: monthData.month !== visibleMonth || monthData.loading, error: monthData.month === visibleMonth ? monthData.error : "", retry: () => setReload((value) => value + 1), selectedDate, onOpen: (date, event) => {
      openedByKeyboard.current = event.detail === 0, openDate(date);
    }, onMonth: changeMonth })),
    h5(DayDialog, { container: surface.current, date: active ? selectedDate : null, detail, loading: dayLoading, error: dayError, onClose: closeDate, onDate: openDate, onReload: () => setReload((value) => value + 1), openedByKeyboard: openedByKeyboard.current, onRestoreFocus: () => {
      active && restoreFocus();
    } })
  );
}
function apply(ctx) {
  ctx.inject(["assistantApps", "connection"], (scope) => {
    let call = async (endpoint, payload, signal = AbortSignal.timeout(2e4)) => {
      let response = await scope.connection.rpc.call(CHANNEL, endpoint, payload, signal);
      if (response?.ok === !0) return response.value;
      let error = new Error(response?.error?.message || "".concat(endpoint, " \u8BF7\u6C42\u5931\u8D25"));
      throw error.code = response?.error?.details?.domainCode || response?.error?.code, error;
    };
    scope.effect(() => {
      let style = document.createElement("style");
      return style.dataset.pluginCss = CSS_ID, style.textContent = CSS2, document.head.appendChild(style), () => style.remove();
    }), scope.effect(() => scope.assistantApps.register({ id: "dsh-health", label: "\u5065\u8EAB\u996E\u98DF", order: 30, icon: NavIcon, component: (props) => h5(HealthApp, { ...props, call, watchChanges: scope.assistantApps.watchChanges }), companionConversation: !0 }));
  });
}

    })(module, exports, require)
    return module.exports
  },
})
