// Generated from packages/dsh-skill-map/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-skill-map",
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

// vora/packages/dsh-skill-map/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);

// vora/packages/dsh-skill-map/dsh/ui/app.js
var React45 = __toESM(require("react"), 1);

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
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope3] = createContextScope(PROVIDER_NAME2), [CollectionProviderImpl, useCollectionContext] = createCollectionContext(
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
  function useCollection3(scope) {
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
  return __name6(useCollection3, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection3,
    createCollectionScope3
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
  let PROVIDER_NAME2 = name + "CollectionProvider", [createCollectionContext, createCollectionScope3] = createContextScope(PROVIDER_NAME2), [CollectionContextProvider, useCollectionContext] = createCollectionContext(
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
  function useCollection3(scope) {
    let { itemMap } = useCollectionContext(name + "CollectionConsumer", scope);
    return itemMap;
  }
  return __name6(useCollection3, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    {
      createCollectionScope: createCollectionScope3,
      useCollection: useCollection3,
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
  let nodes2 = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name15((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes2.push(walker.currentNode);
  return nodes2;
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
      for (var p3 in s) Object.prototype.hasOwnProperty.call(s, p3) && (t[p3] = s[p3]);
    }
    return t;
  }, __assign.apply(this, arguments);
};
function __rest(s, e) {
  var t = {};
  for (var p3 in s) Object.prototype.hasOwnProperty.call(s, p3) && e.indexOf(p3) < 0 && (t[p3] = s[p3]);
  if (s != null && typeof Object.getOwnPropertySymbols == "function")
    for (var i = 0, p3 = Object.getOwnPropertySymbols(s); i < p3.length; i++)
      e.indexOf(p3[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p3[i]) && (t[p3[i]] = s[p3[i]]);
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
function injectStyles(tag, css2) {
  tag.styleSheet ? tag.styleSheet.cssText = css2 : tag.appendChild(document.createTextNode(css2));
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
    return useLayoutEffect2(() => (setTitleCount((count4) => count4 + 1), () => setTitleCount((count4) => count4 - 1)), [setTitleCount]), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.h2, { id: context.titleId, ...titleProps, ref: forwardedRef });
  }, "DialogTitle")
), DESCRIPTION_NAME = "DialogDescription", DialogDescription = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeDialog, ...descriptionProps } = props, context = useDialogContext(DESCRIPTION_NAME, __scopeDialog), { setDescriptionCount } = context;
    return useLayoutEffect2(() => (setDescriptionCount((count4) => count4 + 1), () => setDescriptionCount((count4) => count4 - 1)), [setDescriptionCount]), /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Primitive.p, { id: context.descriptionId, ...descriptionProps, ref: forwardedRef });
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
        let entry = entries[0], width2, height;
        if ("borderBoxSize" in entry) {
          let borderSizeEntry = entry.borderBoxSize, borderSize = Array.isArray(borderSizeEntry) ? borderSizeEntry[0] : borderSizeEntry;
          width2 = borderSize.inlineSize, height = borderSize.blockSize;
        } else
          width2 = element.offsetWidth, height = element.offsetHeight;
        setSize({ width: width2, height });
      });
      return resizeObserver.observe(element, { box: "border-box" }), () => resizeObserver.unobserve(element);
    } else
      setSize(void 0);
  }, [element]), size4;
}
__name19(useSize, "useSize");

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
function rectToClientRect(rect2) {
  let {
    x,
    y,
    width: width2,
    height
  } = rect2;
  return {
    width: width2,
    height,
    top: y,
    left: x,
    right: x + width2,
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
  })), rect2 = elementContext === "floating" ? {
    x,
    y,
    width: rects.floating.width,
    height: rects.floating.height
  } : rects.reference, offsetParent = await (platform2.getOffsetParent == null ? void 0 : platform2.getOffsetParent(elements.floating)), offsetScale = await (platform2.isElement == null ? void 0 : platform2.isElement(offsetParent)) && await (platform2.getScale == null ? void 0 : platform2.getScale(offsetParent)) || {
    x: 1,
    y: 1
  }, elementClientRect = rectToClientRect(platform2.convertOffsetParentRelativeRectToViewportRelativeRect ? await platform2.convertOffsetParentRelativeRectToViewportRelativeRect({
    elements,
    rect: rect2,
    offsetParent,
    strategy
  }) : rect2);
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
      reset: reset2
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
    }, reset2 && resetCount < MAX_RESET_COUNT && (resetCount++, typeof reset2 == "object" && (reset2.placement && (statefulPlacement = reset2.placement), reset2.rects && (rects = reset2.rects === !0 ? await platform2.getElementRects({
      reference,
      floating,
      strategy
    }) : reset2.rects), {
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
function getSideOffsets(overflow, rect2) {
  return {
    top: overflow.top - rect2.height,
    right: overflow.right - rect2.width,
    bottom: overflow.bottom - rect2.height,
    left: overflow.left - rect2.width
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
        width: width2,
        height
      } = rects.floating, heightSide, widthSide;
      side === "top" || side === "bottom" ? (heightSide = side, widthSide = alignment === (await (platform2.isRTL == null ? void 0 : platform2.isRTL(elements.floating)) ? "start" : "end") ? "left" : "right") : (widthSide = side, heightSide = alignment === "end" ? "top" : "bottom");
      let maximumClippingHeight = height - overflow.top - overflow.bottom, maximumClippingWidth = width2 - overflow.left - overflow.right, overflowAvailableHeight = min(height - overflow[heightSide], maximumClippingHeight), overflowAvailableWidth = min(width2 - overflow[widthSide], maximumClippingWidth), shiftData = state.middlewareData.shift, noShift = !shiftData, availableHeight = overflowAvailableHeight, availableWidth = overflowAvailableWidth;
      shiftData != null && shiftData.enabled.x && (availableWidth = maximumClippingWidth), shiftData != null && shiftData.enabled.y && (availableHeight = maximumClippingHeight), noShift && !alignment && (isYAxis ? availableWidth = width2 - 2 * max(overflow.left, overflow.right) : availableHeight = height - 2 * max(overflow.top, overflow.bottom)), await apply2({
        ...state,
        availableWidth,
        availableHeight
      });
      let nextDimensions = await platform2.getDimensions(elements.floating);
      return width2 !== nextDimensions.width || height !== nextDimensions.height ? {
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
  let css2 = isElement(elementOrCss) ? getComputedStyle2(elementOrCss) : elementOrCss;
  return isNotNone(css2.transform) || isNotNone(css2.translate) || isNotNone(css2.scale) || isNotNone(css2.rotate) || isNotNone(css2.perspective) || !isWebKit() && (isNotNone(css2.backdropFilter) || isNotNone(css2.filter)) || willChangeRe.test(css2.willChange || "") || containRe.test(css2.contain || "");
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
  let css2 = getComputedStyle2(element), width2 = parseFloat(css2.width) || 0, height = parseFloat(css2.height) || 0, hasOffset = isHTMLElement(element), offsetWidth = hasOffset ? element.offsetWidth : width2, offsetHeight = hasOffset ? element.offsetHeight : height, shouldFallback = round(width2) !== offsetWidth || round(height) !== offsetHeight;
  return shouldFallback && (width2 = offsetWidth, height = offsetHeight), {
    width: width2,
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
  let rect2 = domElement.getBoundingClientRect(), {
    width: width2,
    height,
    $
  } = getCssDimensions(domElement), x = ($ ? round(rect2.width) : rect2.width) / width2, y = ($ ? round(rect2.height) : rect2.height) / height;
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
  let visualOffsets = shouldAddVisualOffsets(domElement, isFixedStrategy, offsetParent) ? getVisualOffsets(domElement) : createCoords(0), x = (clientRect.left + visualOffsets.x) / scale.x, y = (clientRect.top + visualOffsets.y) / scale.y, width2 = clientRect.width / scale.x, height = clientRect.height / scale.y;
  if (domElement && offsetParent) {
    let win = getWindow(domElement), offsetWin = isElement(offsetParent) ? getWindow(offsetParent) : offsetParent, currentWin = win, currentIFrame = getFrameElement(currentWin);
    for (; currentIFrame && offsetWin !== currentWin; ) {
      let iframeScale = getScale(currentIFrame), iframeRect = currentIFrame.getBoundingClientRect(), css2 = getComputedStyle2(currentIFrame), left = iframeRect.left + (currentIFrame.clientLeft + parseFloat(css2.paddingLeft)) * iframeScale.x, top = iframeRect.top + (currentIFrame.clientTop + parseFloat(css2.paddingTop)) * iframeScale.y;
      x *= iframeScale.x, y *= iframeScale.y, width2 *= iframeScale.x, height *= iframeScale.y, x += left, y += top, currentWin = getWindow(currentIFrame), currentIFrame = getFrameElement(currentWin);
    }
  }
  return rectToClientRect({
    width: width2,
    height,
    x,
    y
  });
}
function getWindowScrollBarX(element, rect2) {
  let leftScroll = getNodeScroll(element).scrollLeft;
  return rect2 ? rect2.left + leftScroll : getBoundingClientRect(getDocumentElement(element)).left + leftScroll;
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
    rect: rect2,
    offsetParent,
    strategy
  } = _ref, isFixed = strategy === "fixed", documentElement = getDocumentElement(offsetParent), topLayer = elements ? isTopLayer(elements.floating) : !1;
  if (offsetParent === documentElement || topLayer && isFixed)
    return rect2;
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
    width: rect2.width * scale.x,
    height: rect2.height * scale.y,
    x: rect2.x * scale.x - scroll.scrollLeft * scale.x + offsets.x + htmlOffset.x,
    y: rect2.y * scale.y - scroll.scrollTop * scale.y + offsets.y + htmlOffset.y
  };
}
function getClientRects(element) {
  return element.getClientRects ? Array.from(element.getClientRects()) : [];
}
function getDocumentRect(html) {
  let scroll = getNodeScroll(html), body = html.ownerDocument.body, width2 = max(html.scrollWidth, html.clientWidth, body.scrollWidth, body.clientWidth), height = max(html.scrollHeight, html.clientHeight, body.scrollHeight, body.clientHeight), x = -scroll.scrollLeft + getWindowScrollBarX(html), y = -scroll.scrollTop;
  return getComputedStyle2(body).direction === "rtl" && (x += max(html.clientWidth, body.clientWidth) - width2), {
    width: width2,
    height,
    x,
    y
  };
}
var SCROLLBAR_MAX = 25;
function getViewportRect(element, strategy, rootBoundary) {
  rootBoundary === void 0 && (rootBoundary = "viewport");
  let isLayoutViewport = rootBoundary === "layoutViewport", win = getWindow(element), html = getDocumentElement(element), visualViewport = win.visualViewport, width2 = html.clientWidth, height = html.clientHeight, x = 0, y = 0;
  if (visualViewport) {
    let layoutRelativeClientCoords = !isWebKit() || strategy === "fixed";
    isLayoutViewport ? layoutRelativeClientCoords || (x = -visualViewport.offsetLeft, y = -visualViewport.offsetTop) : (width2 = visualViewport.width, height = visualViewport.height, layoutRelativeClientCoords && (x = visualViewport.offsetLeft, y = visualViewport.offsetTop));
  }
  if (getWindowScrollBarX(html) <= 0) {
    let doc = html.ownerDocument, body = doc.body, bodyStyles = getComputedStyle(body), bodyMarginInline = doc.compatMode === "CSS1Compat" && parseFloat(bodyStyles.marginLeft) + parseFloat(bodyStyles.marginRight) || 0, reservedWidth = Math.abs(html.clientWidth - body.clientWidth - bodyMarginInline), gutter = getComputedStyle(html).scrollbarGutter === "stable both-edges" ? reservedWidth / 2 : reservedWidth;
    gutter <= SCROLLBAR_MAX && (width2 -= gutter);
  }
  return {
    width: width2,
    height,
    x,
    y
  };
}
function getInnerBoundingClientRect(element, strategy) {
  let clientRect = getBoundingClientRect(element, !0, strategy === "fixed"), top = clientRect.top + element.clientTop, left = clientRect.left + element.clientLeft, scale = getScale(element), width2 = element.clientWidth * scale.x, height = element.clientHeight * scale.y, x = left * scale.x, y = top * scale.y;
  return {
    width: width2,
    height,
    x,
    y
  };
}
function getClientRectFromClippingAncestor(element, clippingAncestor, strategy) {
  let rect2;
  if (clippingAncestor === "viewport" || clippingAncestor === "layoutViewport")
    rect2 = getViewportRect(element, strategy, clippingAncestor);
  else if (clippingAncestor === "document")
    rect2 = getDocumentRect(getDocumentElement(element));
  else if (isElement(clippingAncestor))
    rect2 = getInnerBoundingClientRect(clippingAncestor, strategy);
  else {
    let visualOffsets = getVisualOffsets(element);
    rect2 = {
      x: clippingAncestor.x - visualOffsets.x,
      y: clippingAncestor.y - visualOffsets.y,
      width: clippingAncestor.width,
      height: clippingAncestor.height
    };
  }
  return rectToClientRect(rect2);
}
function getClippingElementAncestors(element, cache2) {
  let cachedResult = cache2.get(element);
  if (cachedResult)
    return cachedResult;
  let result = getOverflowAncestors(element, [], !1).filter((el) => isElement(el) && getNodeName(el) !== "body"), lastKeptComputedStyle = null, elementIsFixed = getComputedStyle2(element).position === "fixed", currentNode = elementIsFixed ? getParentNode(element) : element;
  for (; isElement(currentNode) && !isLastTraversableNode(currentNode); ) {
    let computedStyle = getComputedStyle2(currentNode), currentNodeIsContaining = isContainingBlock(currentNode), lastPosition = lastKeptComputedStyle ? lastKeptComputedStyle.position : elementIsFixed ? "fixed" : "";
    !currentNodeIsContaining && (lastPosition === "fixed" || lastPosition === "absolute" && computedStyle.position === "static") ? result = result.filter((ancestor) => ancestor !== currentNode) : lastKeptComputedStyle = computedStyle, currentNode = getParentNode(currentNode);
  }
  return cache2.set(element, result), result;
}
function getClippingRect(_ref) {
  let {
    element,
    boundary,
    rootBoundary,
    strategy
  } = _ref, clippingAncestors = [...boundary === "clippingAncestors" ? isTopLayer(element) ? [] : getClippingElementAncestors(element, this._c) : [].concat(boundary), rootBoundary], firstRect = getClientRectFromClippingAncestor(element, clippingAncestors[0], strategy), top = firstRect.top, right = firstRect.right, bottom = firstRect.bottom, left = firstRect.left;
  for (let i = 1; i < clippingAncestors.length; i++) {
    let rect2 = getClientRectFromClippingAncestor(element, clippingAncestors[i], strategy);
    top = max(rect2.top, top), right = min(rect2.right, right), bottom = min(rect2.bottom, bottom), left = max(rect2.left, left);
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
    width: width2,
    height
  } = getCssDimensions(element);
  return {
    width: width2,
    height
  };
}
function getRectRelativeToOffsetParent(element, offsetParent, strategy) {
  let isOffsetParentAnElement = isHTMLElement(offsetParent), documentElement = getDocumentElement(offsetParent), isFixed = strategy === "fixed", rect2 = getBoundingClientRect(element, !0, isFixed, offsetParent), scroll = {
    scrollLeft: 0,
    scrollTop: 0
  }, offsets = createCoords(0);
  if ((isOffsetParentAnElement || !isFixed) && ((getNodeName(offsetParent) !== "body" || isOverflowElement(documentElement)) && (scroll = getNodeScroll(offsetParent)), isOffsetParentAnElement)) {
    let offsetRect = getBoundingClientRect(offsetParent, !0, isFixed, offsetParent);
    offsets.x = offsetRect.x + offsetParent.clientLeft, offsets.y = offsetRect.y + offsetParent.clientTop;
  }
  !isOffsetParentAnElement && documentElement && (offsets.x = getWindowScrollBarX(documentElement));
  let htmlOffset = documentElement && !isOffsetParentAnElement && !isFixed ? getHTMLOffset(documentElement, scroll) : createCoords(0), x = rect2.left + scroll.scrollLeft - offsets.x - htmlOffset.x, y = rect2.top + scroll.scrollTop - offsets.y - htmlOffset.y;
  return {
    x,
    y,
    width: rect2.width,
    height: rect2.height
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
      width: width2,
      height
    } = elementRectForRootMargin;
    if (skip || onMove(), !width2 || !height)
      return;
    let insetTop = floor(top), insetRight = floor(root.clientWidth - (left + width2)), insetBottom = floor(root.clientHeight - (top + height)), insetLeft = floor(left), options2 = {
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
  let cache2 = /* @__PURE__ */ new Map(), mergedOptions = options2 ?? {}, platformWithCache = {
    ...platform,
    ...mergedOptions.platform,
    _c: cache2
  };
  return computePosition(reference, floating, {
    ...mergedOptions,
    platform: platformWithCache
  });
};

// vora/node_modules/@floating-ui/react-dom/dist/floating-ui.react-dom.mjs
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

// vora/node_modules/@radix-ui/react-arrow/dist/index.mjs
var React31 = __toESM(require("react"), 1);
var import_jsx_runtime11 = require("react/jsx-runtime"), __defProp21 = Object.defineProperty, __name20 = (target, value) => __defProp21(target, "name", { value, configurable: !0 }), Arrow = /* @__PURE__ */ React31.forwardRef(
  /* @__PURE__ */ __name20(function(props, forwardedRef) {
    let { children, width: width2 = 10, height = 5, ...arrowProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      Primitive.svg,
      {
        ...arrowProps,
        ref: forwardedRef,
        width: width2,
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

// vora/node_modules/@radix-ui/react-use-previous/dist/index.mjs
var React35 = __toESM(require("react"), 1), __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 });
function usePrevious(value) {
  let ref = React35.useRef({ value, previous: value });
  return React35.useMemo(() => (ref.current.value !== value && (ref.current.previous = ref.current.value, ref.current.value = value), ref.current.previous), [value]);
}
__name24(usePrevious, "usePrevious");

// vora/node_modules/@radix-ui/number/dist/index.mjs
var __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 });
function clamp2(value, [min2, max2]) {
  return Math.min(max2, Math.max(min2, value));
}
__name25(clamp2, "clamp");

// vora/node_modules/@radix-ui/react-popover/dist/index.mjs
var dist_exports3 = {};
__export(dist_exports3, {
  Anchor: () => Anchor2,
  Arrow: () => Arrow22,
  Close: () => Close,
  Content: () => Content2,
  Popover: () => Popover,
  PopoverAnchor: () => PopoverAnchor,
  PopoverArrow: () => PopoverArrow,
  PopoverClose: () => PopoverClose,
  PopoverContent: () => PopoverContent,
  PopoverPortal: () => PopoverPortal,
  PopoverTrigger: () => PopoverTrigger,
  Portal: () => Portal3,
  Root: () => Root23,
  Trigger: () => Trigger,
  createPopoverScope: () => createPopoverScope
});
var React36 = __toESM(require("react"), 1);
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp27 = Object.defineProperty, __name26 = (target, value) => __defProp27(target, "name", { value, configurable: !0 }), POPOVER_NAME = "Popover", [createPopoverContext, createPopoverScope] = createContextScope(POPOVER_NAME, [
  createPopperScope
]), usePopperScope = createPopperScope(), [PopoverProvider, usePopoverContext] = createPopoverContext(POPOVER_NAME), Popover = /* @__PURE__ */ __name26((props) => {
  let {
    __scopePopover,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !1
  } = props, popperScope = usePopperScope(__scopePopover), triggerRef = React36.useRef(null), [hasCustomAnchor, setHasCustomAnchor] = React36.useState(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: POPOVER_NAME
  });
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    PopoverProvider,
    {
      scope: __scopePopover,
      contentId: useId(),
      triggerRef,
      open,
      onOpenChange: setOpen,
      onOpenToggle: React36.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      hasCustomAnchor,
      onCustomAnchorAdd: React36.useCallback(() => setHasCustomAnchor(!0), []),
      onCustomAnchorRemove: React36.useCallback(() => setHasCustomAnchor(!1), []),
      modal,
      children
    }
  ) });
}, "Popover"), ANCHOR_NAME2 = "PopoverAnchor", PopoverAnchor = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopePopover, ...anchorProps } = props, context = usePopoverContext(ANCHOR_NAME2, __scopePopover), popperScope = usePopperScope(__scopePopover), { onCustomAnchorAdd, onCustomAnchorRemove } = context;
    return React36.useEffect(() => (onCustomAnchorAdd(), () => onCustomAnchorRemove()), [onCustomAnchorAdd, onCustomAnchorRemove]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "PopoverAnchor")
), TRIGGER_NAME2 = "PopoverTrigger", PopoverTrigger = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopePopover, ...triggerProps } = props, context = usePopoverContext(TRIGGER_NAME2, __scopePopover), popperScope = usePopperScope(__scopePopover), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef), trigger = /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.button,
      {
        type: "button",
        "aria-haspopup": "dialog",
        "aria-expanded": context.open,
        "aria-controls": context.open ? context.contentId : void 0,
        "data-state": getState2(context.open),
        ...triggerProps,
        ref: composedTriggerRef,
        onClick: composeEventHandlers(props.onClick, context.onOpenToggle)
      }
    );
    return context.hasCustomAnchor ? trigger : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor, { asChild: !0, ...popperScope, children: trigger });
  }, "PopoverTrigger")
), PORTAL_NAME2 = "PopoverPortal", [PortalProvider2, usePortalContext2] = createPopoverContext(PORTAL_NAME2, {
  forceMount: void 0
}), PopoverPortal = /* @__PURE__ */ __name26((props) => {
  let { __scopePopover, forceMount, children, container } = props, context = usePopoverContext(PORTAL_NAME2, __scopePopover);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PortalProvider2, { scope: __scopePopover, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "PopoverPortal"), CONTENT_NAME3 = "PopoverContent", PopoverContent = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopePopover), { forceMount = portalContext.forceMount, ...contentProps } = props, context = usePopoverContext(CONTENT_NAME3, props.__scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PopoverContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PopoverContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "PopoverContent")
), Slot2 = createSlot("PopoverContent.RemoveScroll"), PopoverContentModal = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let context = usePopoverContext(CONTENT_NAME3, props.__scopePopover), contentRef = React36.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef), isRightClickOutsideRef = React36.useRef(!1);
    return React36.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Combination_default, { as: Slot2, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      PopoverContentImpl,
      {
        ...props,
        ref: composedRefs,
        trapFocus: context.open,
        disableOutsidePointerEvents: !0,
        onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => {
          event.preventDefault(), isRightClickOutsideRef.current || context.triggerRef.current?.focus();
        }),
        onPointerDownOutside: composeEventHandlers(
          props.onPointerDownOutside,
          (event) => {
            let originalEvent = event.detail.originalEvent, ctrlLeftClick = originalEvent.button === 0 && originalEvent.ctrlKey === !0, isRightClick = originalEvent.button === 2 || ctrlLeftClick;
            isRightClickOutsideRef.current = isRightClick;
          },
          { checkForDefaultPrevented: !1 }
        ),
        onFocusOutside: composeEventHandlers(
          props.onFocusOutside,
          (event) => event.preventDefault(),
          { checkForDefaultPrevented: !1 }
        )
      }
    ) });
  }, "PopoverContentModal")
), PopoverContentNonModal = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let context = usePopoverContext(CONTENT_NAME3, props.__scopePopover), hasInteractedOutsideRef = React36.useRef(!1), hasPointerDownOutsideRef = React36.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      PopoverContentImpl,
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
  }, "PopoverContentNonModal")
), PopoverContentImpl = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let {
      __scopePopover,
      trapFocus,
      onOpenAutoFocus,
      onCloseAutoFocus,
      disableOutsidePointerEvents,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      ...contentProps
    } = props, context = usePopoverContext(CONTENT_NAME3, __scopePopover), popperScope = usePopperScope(__scopePopover);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          DismissableLayer,
          {
            asChild: !0,
            disableOutsidePointerEvents,
            onInteractOutside,
            onEscapeKeyDown,
            onPointerDownOutside,
            onFocusOutside,
            onDismiss: () => context.onOpenChange(!1),
            deferPointerDownOutside: !0,
            children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              Content,
              {
                "data-state": getState2(context.open),
                role: "dialog",
                id: context.contentId,
                ...popperScope,
                ...contentProps,
                ref: forwardedRef,
                style: {
                  ...contentProps.style,
                  "--radix-popover-content-transform-origin": "var(--radix-popper-transform-origin)",
                  "--radix-popover-content-available-width": "var(--radix-popper-available-width)",
                  "--radix-popover-content-available-height": "var(--radix-popper-available-height)",
                  "--radix-popover-trigger-width": "var(--radix-popper-anchor-width)",
                  "--radix-popover-trigger-height": "var(--radix-popper-anchor-height)"
                }
              }
            )
          }
        )
      }
    );
  }, "PopoverContentImpl")
), CLOSE_NAME2 = "PopoverClose", PopoverClose = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopePopover, ...closeProps } = props, context = usePopoverContext(CLOSE_NAME2, __scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "PopoverClose")
), PopoverArrow = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopePopover, ...arrowProps } = props, popperScope = usePopperScope(__scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "PopoverArrow")
);
function getState2(open) {
  return open ? "open" : "closed";
}
__name26(getState2, "getState");
var Root23 = Popover, Anchor2 = PopoverAnchor, Trigger = PopoverTrigger, Portal3 = PopoverPortal, Content2 = PopoverContent, Close = PopoverClose, Arrow22 = PopoverArrow;

// vora/node_modules/@radix-ui/react-select/dist/index.mjs
var dist_exports5 = {};
__export(dist_exports5, {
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
var React37 = __toESM(require("react"), 1), ReactDOM4 = __toESM(require("react-dom"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime"), __defProp28 = Object.defineProperty, __name27 = (target, value) => __defProp28(target, "name", { value, configurable: !0 }), OPEN_KEYS = [" ", "Enter", "ArrowUp", "ArrowDown"], SELECTION_KEYS = [" ", "Enter"], SELECT_NAME = "Select", [Collection2, useCollection2, createCollectionScope2] = createCollection(SELECT_NAME), [createSelectContext, createSelectScope] = createContextScope(SELECT_NAME, [
  createCollectionScope2,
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
  } = props, popperScope = usePopperScope2(__scopeSelect), [trigger, setTrigger] = React37.useState(null), [valueNode, setValueNode] = React37.useState(null), [valueNodeHasChildren, setValueNodeHasChildren] = React37.useState(!1), direction = useDirection(dir), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: SELECT_NAME
  }), [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue,
    onChange: onValueChange,
    caller: SELECT_NAME
  }), triggerPointerDownPosRef = React37.useRef(null), initialValueRef = React37.useRef(value);
  React37.useEffect(() => {
    let associatedForm = form ? trigger?.ownerDocument.getElementById(form) : trigger?.form;
    if (associatedForm instanceof HTMLFormElement) {
      let reset2 = /* @__PURE__ */ __name27(() => setValue(initialValueRef.current), "reset");
      return associatedForm.addEventListener("reset", reset2), () => associatedForm.removeEventListener("reset", reset2);
    }
  }, [form, trigger, setValue]);
  let isFormControl = trigger ? !!form || !!trigger.closest("form") : !0, [nativeOptionsSet, setNativeOptionsSet] = React37.useState(/* @__PURE__ */ new Set()), contentId = useId(), nativeSelectKey = Array.from(nativeOptionsSet).map((option) => option.props.value).join(";"), handleNativeOptionAdd = React37.useCallback((option) => {
    setNativeOptionsSet((prev) => new Set(prev).add(option));
  }, []), handleNativeOptionRemove = React37.useCallback((option) => {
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
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SelectProviderImpl, { scope: __scopeSelect, ...context, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Collection2.Provider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    SelectNativeOptionsProvider,
    {
      scope: __scopeSelect,
      onNativeOptionAdd: handleNativeOptionAdd,
      onNativeOptionRemove: handleNativeOptionRemove,
      children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(context) : children
    }
  ) }) }) });
}
__name27(SelectProvider, "SelectProvider");
var Select = /* @__PURE__ */ __name27((props) => {
  let { __scopeSelect, children, ...providerProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    SelectProvider,
    {
      __scopeSelect,
      ...providerProps,
      internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
        children,
        isFormControl ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          SelectBubbleInput,
          {
            __scopeSelect
          }
        ) : null
      ] })
    }
  );
}, "Select"), TRIGGER_NAME3 = "SelectTrigger", SelectTrigger = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, disabled = !1, ...triggerProps } = props, popperScope = usePopperScope2(__scopeSelect), context = useSelectContext(TRIGGER_NAME3, __scopeSelect), isDisabled = context.disabled || disabled, composedRefs = useComposedRefs(forwardedRef, context.onTriggerChange), getItems = useCollection2(__scopeSelect), pointerTypeRef = React37.useRef("touch"), [searchRef, handleTypeaheadSearch, resetTypeahead] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.value === context.value), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem !== void 0 && context.onValueChange(nextItem.value);
    }), handleOpen = /* @__PURE__ */ __name27((pointerEvent) => {
      isDisabled || (context.onOpenChange(!0), resetTypeahead()), pointerEvent && (context.triggerPointerDownPosRef.current = {
        x: Math.round(pointerEvent.pageX),
        y: Math.round(pointerEvent.pageY)
      });
    }, "handleOpen");
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
), VALUE_NAME = "SelectValue", SelectValue = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, className, style, children, placeholder = "", ...valueProps } = props, context = useSelectContext(VALUE_NAME, __scopeSelect), { onValueNodeHasChildrenChange } = context, hasChildren = children !== void 0, composedRefs = useComposedRefs(forwardedRef, context.onValueNodeChange);
    useLayoutEffect2(() => {
      onValueNodeHasChildrenChange(hasChildren);
    }, [onValueNodeHasChildrenChange, hasChildren]);
    let showPlaceholder = shouldShowPlaceholder(context.value);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.span,
      {
        ...valueProps,
        asChild: showPlaceholder ? !1 : valueProps.asChild,
        ref: composedRefs,
        style: { pointerEvents: "none" },
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(React37.Fragment, { children: showPlaceholder ? placeholder : children }, showPlaceholder ? "placeholder" : "value")
      }
    );
  }, "SelectValue")
), SelectIcon = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, children, ...iconProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Primitive.span, { "aria-hidden": !0, ...iconProps, ref: forwardedRef, children: children || "\u25BC" });
  }, "SelectIcon")
), PORTAL_NAME3 = "SelectPortal", [PortalProvider3, usePortalContext3] = createSelectContext(PORTAL_NAME3, {
  forceMount: void 0
}), SelectPortal = /* @__PURE__ */ __name27((props) => {
  let { __scopeSelect, forceMount, ...portalProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(PortalProvider3, { scope: props.__scopeSelect, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Portal, { asChild: !0, ...portalProps }) });
}, "SelectPortal"), CONTENT_NAME4 = "SelectContent", SelectContent = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let portalContext = usePortalContext3(CONTENT_NAME4, props.__scopeSelect), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useSelectContext(CONTENT_NAME4, props.__scopeSelect), [fragment, setFragment] = React37.useState();
    return useLayoutEffect2(() => {
      setFragment(new DocumentFragment());
    }, []), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Presence, { present: forceMount || context.open, children: ({ present }) => present ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SelectContentImpl, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SelectContentFragment, { ...contentProps, fragment }) });
  }, "SelectContent")
), SelectContentFragment = /* @__PURE__ */ React37.forwardRef(/* @__PURE__ */ __name27(function(props, forwardedRef) {
  let { __scopeSelect, children, fragment } = props;
  return fragment ? ReactDOM4.createPortal(
    /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SelectContentProvider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Collection2.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("div", { ref: forwardedRef, children }) }) }),
    fragment
  ) : null;
}, "SelectContentFragment")), CONTENT_MARGIN = 10, [SelectContentProvider, useSelectContentContext] = createSelectContext(CONTENT_NAME4), Slot3 = createSlot("SelectContent.RemoveScroll"), SelectContentImpl = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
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
    } = props, context = useSelectContext(CONTENT_NAME4, __scopeSelect), [content, setContent] = React37.useState(null), [viewport, setViewport] = React37.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [selectedItem, setSelectedItem] = React37.useState(null), [selectedItemText, setSelectedItemText] = React37.useState(
      null
    ), getItems = useCollection2(__scopeSelect), [isPositioned, setIsPositioned] = React37.useState(!1), firstValidItemFoundRef = React37.useRef(!1);
    React37.useEffect(() => {
      if (content) return hideOthers(content);
    }, [content]), useFocusGuards();
    let focusFirst3 = React37.useCallback(
      (candidates) => {
        let [firstItem, ...restItems] = getItems().map((item) => item.ref.current), [lastItem] = restItems.slice(-1), PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
        for (let candidate of candidates)
          if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate?.scrollIntoView({ block: "nearest" }), candidate === firstItem && viewport && (viewport.scrollTop = 0), candidate === lastItem && viewport && (viewport.scrollTop = viewport.scrollHeight), candidate?.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
      },
      [getItems, viewport]
    ), focusSelectedItem = React37.useCallback(
      () => focusFirst3([selectedItem, content]),
      [focusFirst3, selectedItem, content]
    );
    React37.useEffect(() => {
      isPositioned && focusSelectedItem();
    }, [isPositioned, focusSelectedItem]);
    let { onOpenChange, triggerPointerDownPosRef } = context;
    React37.useEffect(() => {
      if (content) {
        let pointerMoveDelta = { x: 0, y: 0 }, handlePointerMove = /* @__PURE__ */ __name27((event) => {
          pointerMoveDelta = {
            x: Math.abs(Math.round(event.pageX) - (triggerPointerDownPosRef.current?.x ?? 0)),
            y: Math.abs(Math.round(event.pageY) - (triggerPointerDownPosRef.current?.y ?? 0))
          };
        }, "handlePointerMove"), handlePointerUp = /* @__PURE__ */ __name27((event) => {
          pointerMoveDelta.x <= 10 && pointerMoveDelta.y <= 10 ? event.preventDefault() : event.composedPath().includes(content) || onOpenChange(!1), document.removeEventListener("pointermove", handlePointerMove), triggerPointerDownPosRef.current = null;
        }, "handlePointerUp");
        return triggerPointerDownPosRef.current !== null && (document.addEventListener("pointermove", handlePointerMove), document.addEventListener("pointerup", handlePointerUp, { capture: !0, once: !0 })), () => {
          document.removeEventListener("pointermove", handlePointerMove), document.removeEventListener("pointerup", handlePointerUp, { capture: !0 });
        };
      }
    }, [content, onOpenChange, triggerPointerDownPosRef]), React37.useEffect(() => {
      let close = /* @__PURE__ */ __name27(() => onOpenChange(!1), "close");
      return window.addEventListener("blur", close), window.addEventListener("resize", close), () => {
        window.removeEventListener("blur", close), window.removeEventListener("resize", close);
      };
    }, [onOpenChange]);
    let [searchRef, handleTypeaheadSearch] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.ref.current === document.activeElement), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem && setTimeout(() => nextItem.ref.current?.focus());
    }), itemRefCallback = React37.useCallback(
      (node, value, disabled) => {
        let isFirstValidItem = !firstValidItemFoundRef.current && !disabled;
        (context.value !== void 0 && context.value === value || isFirstValidItem) && (setSelectedItem(node), isFirstValidItem && (firstValidItemFoundRef.current = !0));
      },
      [context.value]
    ), handleItemLeave = React37.useCallback(() => content?.focus(), [content]), itemTextRefCallback = React37.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Combination_default, { as: Slot3, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
            children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents: !0,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside: (event) => event.preventDefault(),
                onDismiss: () => context.onOpenChange(!1),
                children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
                        setTimeout(() => focusFirst3(candidateNodes)), event.preventDefault();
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
), SelectItemAlignedPosition = /* @__PURE__ */ React37.forwardRef(/* @__PURE__ */ __name27(function(props, forwardedRef) {
  let { __scopeSelect, onPlaced, ...popperProps } = props, context = useSelectContext(CONTENT_NAME4, __scopeSelect), contentContext = useSelectContentContext(CONTENT_NAME4, __scopeSelect), [contentWrapper, setContentWrapper] = React37.useState(null), [content, setContent] = React37.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), getItems = useCollection2(__scopeSelect), shouldExpandOnScrollRef = React37.useRef(!1), shouldRepositionRef = React37.useRef(!0), { viewport, selectedItem, selectedItemText, focusSelectedItem } = contentContext, position = React37.useCallback(() => {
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
  let [contentZIndex, setContentZIndex] = React37.useState();
  useLayoutEffect2(() => {
    content && setContentZIndex(window.getComputedStyle(content).zIndex);
  }, [content]);
  let handleScrollButtonChange = React37.useCallback(
    (node) => {
      node && shouldRepositionRef.current === !0 && (position(), focusSelectedItem?.(), shouldRepositionRef.current = !1);
    },
    [position, focusSelectedItem]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
    SelectViewportProvider,
    {
      scope: __scopeSelect,
      contentWrapper,
      shouldExpandOnScrollRef,
      onScrollButtonChange: handleScrollButtonChange,
      children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
        "div",
        {
          ref: setContentWrapper,
          style: {
            display: "flex",
            flexDirection: "column",
            position: "fixed",
            zIndex: contentZIndex
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
}, "SelectItemAlignedPosition")), SelectPopperPosition = /* @__PURE__ */ React37.forwardRef(/* @__PURE__ */ __name27(function(props, forwardedRef) {
  let {
    __scopeSelect,
    align = "start",
    collisionPadding = CONTENT_MARGIN,
    ...popperProps
  } = props, popperScope = usePopperScope2(__scopeSelect);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
}, "SelectPopperPosition")), [SelectViewportProvider, useSelectViewportContext] = createSelectContext(CONTENT_NAME4, {}), VIEWPORT_NAME = "SelectViewport", SelectViewport = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, nonce, ...viewportProps } = props, contentContext = useSelectContentContext(VIEWPORT_NAME, __scopeSelect), viewportContext = useSelectViewportContext(VIEWPORT_NAME, __scopeSelect), composedRefs = useComposedRefs(forwardedRef, contentContext.onViewportChange), prevScrollTopRef = React37.useRef(0);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
        "style",
        {
          dangerouslySetInnerHTML: {
            __html: "[data-radix-select-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-select-viewport]::-webkit-scrollbar{display:none}"
          },
          nonce
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Collection2.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
), GROUP_NAME2 = "SelectGroup", [SelectGroupContextProvider, useSelectGroupContext] = createSelectContext(GROUP_NAME2), SelectGroup = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, ...groupProps } = props, groupId = useId();
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SelectGroupContextProvider, { scope: __scopeSelect, id: groupId, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Primitive.div, { role: "group", "aria-labelledby": groupId, ...groupProps, ref: forwardedRef }) });
  }, "SelectGroup")
), LABEL_NAME = "SelectLabel", SelectLabel = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, ...labelProps } = props, groupContext = useSelectGroupContext(LABEL_NAME, __scopeSelect);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Primitive.div, { id: groupContext.id, ...labelProps, ref: forwardedRef });
  }, "SelectLabel")
), ITEM_NAME2 = "SelectItem", [SelectItemContextProvider, useSelectItemContext] = createSelectContext(ITEM_NAME2), SelectItem = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      __scopeSelect,
      value,
      disabled = !1,
      textValue: textValueProp,
      ...itemProps
    } = props, context = useSelectContext(ITEM_NAME2, __scopeSelect), contentContext = useSelectContentContext(ITEM_NAME2, __scopeSelect), isSelected = context.value === value, [textValue, setTextValue] = React37.useState(textValueProp ?? ""), [isFocused, setIsFocused] = React37.useState(!1), handleItemRefCallback = useCallbackRef(
      (node) => contentContext.itemRefCallback?.(node, value, disabled)
    ), composedRefs = useComposedRefs(forwardedRef, handleItemRefCallback), textId = useId(), pointerTypeRef = React37.useRef("touch"), handleSelect = /* @__PURE__ */ __name27(() => {
      disabled || (context.onValueChange(value), context.onOpenChange(!1));
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      SelectItemContextProvider,
      {
        scope: __scopeSelect,
        value,
        disabled,
        textId,
        isSelected,
        onItemTextChange: React37.useCallback((node) => {
          setTextValue((prevTextValue) => prevTextValue || (node?.textContent ?? "").trim());
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          Collection2.ItemSlot,
          {
            scope: __scopeSelect,
            value,
            disabled,
            textValue,
            children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
), ITEM_TEXT_NAME = "SelectItemText", SelectItemText = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, className, style, ...itemTextProps } = props, context = useSelectContext(ITEM_TEXT_NAME, __scopeSelect), contentContext = useSelectContentContext(ITEM_TEXT_NAME, __scopeSelect), itemContext = useSelectItemContext(ITEM_TEXT_NAME, __scopeSelect), nativeOptionsContext = useSelectNativeOptionsContext(ITEM_TEXT_NAME, __scopeSelect), [itemTextNode, setItemTextNode] = React37.useState(null), handleItemTextRefCallback = useCallbackRef(
      (node) => contentContext.itemTextRefCallback?.(node, itemContext.value, itemContext.disabled)
    ), composedRefs = useComposedRefs(
      forwardedRef,
      setItemTextNode,
      itemContext.onItemTextChange,
      handleItemTextRefCallback
    ), textContent = itemTextNode?.textContent, nativeOption = React37.useMemo(
      () => /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("option", { value: itemContext.value, disabled: itemContext.disabled, children: textContent }, itemContext.value),
      [itemContext.disabled, itemContext.value, textContent]
    ), { onNativeOptionAdd, onNativeOptionRemove } = nativeOptionsContext;
    return useLayoutEffect2(() => (onNativeOptionAdd(nativeOption), () => onNativeOptionRemove(nativeOption)), [onNativeOptionAdd, onNativeOptionRemove, nativeOption]), /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Primitive.span, { id: itemContext.textId, ...itemTextProps, ref: composedRefs }),
      itemContext.isSelected && context.valueNode && !context.valueNodeHasChildren && !shouldShowPlaceholder(context.value) ? ReactDOM4.createPortal(itemTextProps.children, context.valueNode) : null
    ] });
  }, "SelectItemText")
), ITEM_INDICATOR_NAME = "SelectItemIndicator", SelectItemIndicator = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, ...itemIndicatorProps } = props;
    return useSelectItemContext(ITEM_INDICATOR_NAME, __scopeSelect).isSelected ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Primitive.span, { "aria-hidden": !0, ...itemIndicatorProps, ref: forwardedRef }) : null;
  }, "SelectItemIndicator")
), SCROLL_UP_BUTTON_NAME = "SelectScrollUpButton", SelectScrollUpButton = /* @__PURE__ */ React37.forwardRef(/* @__PURE__ */ __name27(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), [canScrollUp, setCanScrollUp] = React37.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let canScrollUp2 = viewport.scrollTop > 0;
        setCanScrollUp(canScrollUp2);
      };
      var handleScroll2 = handleScroll22;
      __name27(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollUp ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
}, "SelectScrollUpButton")), SCROLL_DOWN_BUTTON_NAME = "SelectScrollDownButton", SelectScrollDownButton = /* @__PURE__ */ React37.forwardRef(/* @__PURE__ */ __name27(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), [canScrollDown, setCanScrollDown] = React37.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let maxScroll = viewport.scrollHeight - viewport.clientHeight, canScrollDown2 = Math.ceil(viewport.scrollTop) < maxScroll;
        setCanScrollDown(canScrollDown2);
      };
      var handleScroll2 = handleScroll22;
      __name27(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollDown ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
}, "SelectScrollDownButton")), SelectScrollButtonImpl = /* @__PURE__ */ React37.forwardRef(/* @__PURE__ */ __name27(function(props, forwardedRef) {
  let { __scopeSelect, onAutoScroll, ...scrollIndicatorProps } = props, contentContext = useSelectContentContext("SelectScrollButton", __scopeSelect), autoScrollTimerRef = React37.useRef(null), getItems = useCollection2(__scopeSelect), clearAutoScrollTimer = React37.useCallback(() => {
    autoScrollTimerRef.current !== null && (window.clearInterval(autoScrollTimerRef.current), autoScrollTimerRef.current = null);
  }, []);
  return React37.useEffect(() => () => clearAutoScrollTimer(), [clearAutoScrollTimer]), useLayoutEffect2(() => {
    getItems().find((item) => item.ref.current === document.activeElement)?.ref.current?.scrollIntoView({ block: "nearest" });
  }, [getItems]), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
}, "SelectScrollButtonImpl")), SelectSeparator = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Primitive.div, { "aria-hidden": !0, ...separatorProps, ref: forwardedRef });
  }, "SelectSeparator")
), ARROW_NAME2 = "SelectArrow", SelectArrow = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSelect, ...arrowProps } = props, popperScope = usePopperScope2(__scopeSelect);
    return useSelectContentContext(ARROW_NAME2, __scopeSelect).position === "popper" ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef }) : null;
  }, "SelectArrow")
), BUBBLE_INPUT_NAME = "SelectBubbleInput", SelectBubbleInput = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function({ __scopeSelect, ...props }, forwardedRef) {
    let context = useSelectContext(BUBBLE_INPUT_NAME, __scopeSelect), { value, onValueChange, required, disabled, name, autoComplete, form } = context, { nativeOptions, nativeSelectKey } = context, ref = React37.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), selectValue = value ?? "", prevValue = usePrevious(selectValue), hasEmptyValueOption = Array.from(nativeOptions).some(
      (option) => (option.props.value ?? "") === ""
    );
    return React37.useEffect(() => {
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
    }, [prevValue, selectValue]), /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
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
          shouldShowPlaceholder(value) && !hasEmptyValueOption ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("option", { value: "" }) : null,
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
__name27(isFunction2, "isFunction");
function shouldShowPlaceholder(value) {
  return value === "" || value === void 0;
}
__name27(shouldShowPlaceholder, "shouldShowPlaceholder");
function useTypeaheadSearch(onSearchChange) {
  let handleSearchChange = useCallbackRef(onSearchChange), searchRef = React37.useRef(""), timerRef = React37.useRef(0), handleTypeaheadSearch = React37.useCallback(
    (key) => {
      let search = searchRef.current + key;
      handleSearchChange(search), (/* @__PURE__ */ __name27((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search);
    },
    [handleSearchChange]
  ), resetTypeahead = React37.useCallback(() => {
    searchRef.current = "", window.clearTimeout(timerRef.current);
  }, []);
  return React37.useEffect(() => () => window.clearTimeout(timerRef.current), []), [searchRef, handleTypeaheadSearch, resetTypeahead];
}
__name27(useTypeaheadSearch, "useTypeaheadSearch");
function findNextItem(items, search, currentItem) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentItemIndex = currentItem ? items.indexOf(currentItem) : -1, wrappedItems = wrapArray2(items, Math.max(currentItemIndex, 0));
  normalizedSearch.length === 1 && (wrappedItems = wrappedItems.filter((v) => v !== currentItem));
  let nextItem = wrappedItems.find(
    (item) => item.textValue.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextItem !== currentItem ? nextItem : void 0;
}
__name27(findNextItem, "findNextItem");
function wrapArray2(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name27(wrapArray2, "wrapArray");

// vora/node_modules/@radix-ui/react-tabs/dist/index.mjs
var dist_exports6 = {};
__export(dist_exports6, {
  Content: () => Content3,
  List: () => List,
  Root: () => Root24,
  Tabs: () => Tabs,
  TabsContent: () => TabsContent,
  TabsList: () => TabsList,
  TabsTrigger: () => TabsTrigger,
  Trigger: () => Trigger2,
  createTabsScope: () => createTabsScope
});
var React38 = __toESM(require("react"), 1);
var import_jsx_runtime16 = require("react/jsx-runtime"), __defProp29 = Object.defineProperty, __name28 = (target, value) => __defProp29(target, "name", { value, configurable: !0 }), TABS_NAME = "Tabs", [createTabsContext, createTabsScope] = createContextScope(TABS_NAME, [
  createRovingFocusGroupScope
]), useRovingFocusGroupScope = createRovingFocusGroupScope(), [TabsProvider, useTabsContext] = createTabsContext(TABS_NAME), Tabs = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let {
      __scopeTabs,
      value: valueProp,
      onValueChange,
      defaultValue,
      orientation = "horizontal",
      dir,
      activationMode = "automatic",
      ...tabsProps
    } = props, direction = useDirection(dir), [value, setValue] = useControllableState({
      prop: valueProp,
      onChange: onValueChange,
      defaultProp: defaultValue ?? "",
      caller: TABS_NAME
    });
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      TabsProvider,
      {
        scope: __scopeTabs,
        baseId: useId(),
        value,
        onValueChange: setValue,
        orientation,
        dir: direction,
        activationMode,
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          Primitive.div,
          {
            dir: direction,
            "data-orientation": orientation,
            ...tabsProps,
            ref: forwardedRef
          }
        )
      }
    );
  }, "Tabs")
), TAB_LIST_NAME = "TabsList", TabsList = /* @__PURE__ */ React38.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTabs, loop = !0, ...listProps } = props, context = useTabsContext(TAB_LIST_NAME, __scopeTabs), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeTabs);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Root3,
      {
        asChild: !0,
        ...rovingFocusGroupScope,
        orientation: context.orientation,
        dir: context.dir,
        loop,
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          Primitive.div,
          {
            role: "tablist",
            "aria-orientation": context.orientation,
            ...listProps,
            ref: forwardedRef
          }
        )
      }
    );
  }, "TabsList")
), TRIGGER_NAME4 = "TabsTrigger", TabsTrigger = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTabs, value, disabled = !1, ...triggerProps } = props, context = useTabsContext(TRIGGER_NAME4, __scopeTabs), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeTabs), triggerId = makeTriggerId(context.baseId, value), contentId = makeContentId(context.baseId, value), isSelected = value === context.value;
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Item,
      {
        asChild: !0,
        ...rovingFocusGroupScope,
        focusable: !disabled,
        active: isSelected,
        children: /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
          Primitive.button,
          {
            type: "button",
            role: "tab",
            "aria-selected": isSelected,
            "aria-controls": contentId,
            "data-state": isSelected ? "active" : "inactive",
            "data-disabled": disabled ? "" : void 0,
            disabled,
            id: triggerId,
            ...triggerProps,
            ref: forwardedRef,
            onMouseDown: composeEventHandlers(props.onMouseDown, (event) => {
              !disabled && event.button === 0 && event.ctrlKey === !1 ? context.onValueChange(value) : event.preventDefault();
            }),
            onKeyDown: composeEventHandlers(props.onKeyDown, (event) => {
              disabled || event.target !== event.currentTarget || [" ", "Enter"].includes(event.key) && context.onValueChange(value);
            }),
            onFocus: composeEventHandlers(props.onFocus, () => {
              let isAutomaticActivation = context.activationMode !== "manual";
              !isSelected && !disabled && isAutomaticActivation && context.onValueChange(value);
            })
          }
        )
      }
    );
  }, "TabsTrigger")
), CONTENT_NAME5 = "TabsContent", TabsContent = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTabs, value, forceMount, children, ...contentProps } = props, context = useTabsContext(CONTENT_NAME5, __scopeTabs), triggerId = makeTriggerId(context.baseId, value), contentId = makeContentId(context.baseId, value), isSelected = value === context.value, isMountAnimationPreventedRef = React38.useRef(isSelected);
    return React38.useEffect(() => {
      let rAF = requestAnimationFrame(() => isMountAnimationPreventedRef.current = !1);
      return () => cancelAnimationFrame(rAF);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(Presence, { present: forceMount || isSelected, children: ({ present }) => /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.div,
      {
        "data-state": isSelected ? "active" : "inactive",
        "data-orientation": context.orientation,
        role: "tabpanel",
        "aria-labelledby": triggerId,
        hidden: !present,
        id: contentId,
        tabIndex: 0,
        ...contentProps,
        ref: forwardedRef,
        style: {
          ...props.style,
          animationDuration: isMountAnimationPreventedRef.current ? "0s" : void 0
        },
        children: present && children
      }
    ) });
  }, "TabsContent")
);
function makeTriggerId(baseId, value) {
  return "".concat(baseId, "-trigger-").concat(value);
}
__name28(makeTriggerId, "makeTriggerId");
function makeContentId(baseId, value) {
  return "".concat(baseId, "-content-").concat(value);
}
__name28(makeContentId, "makeContentId");
var Root24 = Tabs, List = TabsList, Trigger2 = TabsTrigger, Content3 = TabsContent;

// vora/node_modules/@radix-ui/react-tooltip/dist/index.mjs
var dist_exports8 = {};
__export(dist_exports8, {
  Arrow: () => Arrow23,
  Content: () => Content22,
  Portal: () => Portal4,
  Provider: () => Provider,
  Root: () => Root32,
  Tooltip: () => Tooltip,
  TooltipArrow: () => TooltipArrow,
  TooltipContent: () => TooltipContent,
  TooltipPortal: () => TooltipPortal,
  TooltipProvider: () => TooltipProvider,
  TooltipTrigger: () => TooltipTrigger,
  Trigger: () => Trigger3,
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
}, "Tooltip"), TRIGGER_NAME5 = "TooltipTrigger", TooltipTrigger = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name29(function(props, forwardedRef) {
    let { __scopeTooltip, ...triggerProps } = props, context = useTooltipContext(TRIGGER_NAME5, __scopeTooltip), providerContext = useTooltipProviderContext(TRIGGER_NAME5, __scopeTooltip), popperScope = usePopperScope3(__scopeTooltip), ref = React39.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref, context.onTriggerChange), isPointerDownRef = React39.useRef(!1), hasPointerMoveOpenedRef = React39.useRef(!1), handlePointerUp = React39.useCallback(() => isPointerDownRef.current = !1, []);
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
        let target = event.target, pointerPosition = { x: event.clientX, y: event.clientY }, hasEnteredTarget = trigger?.contains(target) || content?.contains(target), isPointerOutsideGraceArea = !isPointInPolygon(pointerPosition, pointerGraceArea);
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
function getExitSideFromRect(point, rect2) {
  let top = Math.abs(rect2.top - point.y), bottom = Math.abs(rect2.bottom - point.y), right = Math.abs(rect2.right - point.x), left = Math.abs(rect2.left - point.x);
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
function getPointsFromRect(rect2) {
  let { top, right, bottom, left } = rect2;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
}
__name29(getPointsFromRect, "getPointsFromRect");
function isPointInPolygon(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name29(isPointInPolygon, "isPointInPolygon");
function getHull(points) {
  let newPoints = points.slice();
  return newPoints.sort((a, b) => a.x < b.x ? -1 : a.x > b.x ? 1 : a.y < b.y ? -1 : a.y > b.y ? 1 : 0), getHullPresorted(newPoints);
}
__name29(getHull, "getHull");
function getHullPresorted(points) {
  if (points.length <= 1) return points.slice();
  let upperHull = [];
  for (let i = 0; i < points.length; i++) {
    let p3 = points[i];
    for (; upperHull.length >= 2; ) {
      let q = upperHull[upperHull.length - 1], r = upperHull[upperHull.length - 2];
      if ((q.x - r.x) * (p3.y - r.y) >= (q.y - r.y) * (p3.x - r.x)) upperHull.pop();
      else break;
    }
    upperHull.push(p3);
  }
  upperHull.pop();
  let lowerHull = [];
  for (let i = points.length - 1; i >= 0; i--) {
    let p3 = points[i];
    for (; lowerHull.length >= 2; ) {
      let q = lowerHull[lowerHull.length - 1], r = lowerHull[lowerHull.length - 2];
      if ((q.x - r.x) * (p3.y - r.y) >= (q.y - r.y) * (p3.x - r.x)) lowerHull.pop();
      else break;
    }
    lowerHull.push(p3);
  }
  return lowerHull.pop(), upperHull.length === 1 && lowerHull.length === 1 && upperHull[0].x === lowerHull[0].x && upperHull[0].y === lowerHull[0].y ? upperHull : upperHull.concat(lowerHull);
}
__name29(getHullPresorted, "getHullPresorted");
var Provider = TooltipProvider, Root32 = Tooltip, Trigger3 = TooltipTrigger, Portal4 = TooltipPortal, Content22 = TooltipContent, Arrow23 = TooltipArrow;

// vora/packages/dsh-skill-map/dsh/ui/controls.js
var React41 = __toESM(require("react"), 1);

// vora/packages/dsh-skill-map/dsh/ui/icons.js
var React40 = __toESM(require("react"), 1);

// vora/node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
var import_react3 = require("react"), defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none"
}, HugeiconsIcon = (0, import_react3.forwardRef)(({ color = "currentColor", size: size4 = 24, strokeWidth, absoluteStrokeWidth = !1, className = "", altIcon, showAlt = !1, icon: icon2, primaryColor, secondaryColor, disableSecondaryOpacity = !1, ...rest }, ref) => {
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
  }, svgChildren = [...showAlt && altIcon ? altIcon : icon2].sort(([, a], [, b]) => {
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
    return (0, import_react3.createElement)(tag, {
      ...attrs,
      ...strokeProps,
      ...fillProps,
      opacity: pathOpacity,
      key: attrs.key
    });
  });
  return (0, import_react3.createElement)("svg", elementProps, svgChildren);
});
HugeiconsIcon.displayName = "HugeiconsIcon";

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Add01Icon.js
var Add01Icon = [
  ["path", { d: "M12.001 5.00003V19.002", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19.002 12.002L4.99998 12.002", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/AlertCircleIcon.js
var AlertCircleIcon = [
  ["circle", { cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 8V12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12.125 15.75H12M12.25 15.75C12.25 15.8881 12.1381 16 12 16C11.8619 16 11.75 15.8881 11.75 15.75C11.75 15.6119 11.8619 15.5 12 15.5C12.1381 15.5 12.25 15.6119 12.25 15.75Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/ArrowDown01Icon.js
var ArrowDown01Icon = [
  ["path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Cancel01Icon.js
var Cancel01Icon = [
  ["path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/CloudDownloadIcon.js
var CloudDownloadIcon = [
  ["path", { d: "M17.4776 9.01106C17.485 9.01102 17.4925 9.01101 17.5 9.01101C19.9853 9.01101 22 11.0294 22 13.5193C22 15.8398 20.25 17.7508 18 18M17.4776 9.01106C17.4924 8.84606 17.5 8.67896 17.5 8.51009C17.5 5.46695 15.0376 3 12 3C9.12324 3 6.76233 5.21267 6.52042 8.03192M17.4776 9.01106C17.3753 10.1476 16.9286 11.1846 16.2428 12.0165M6.52042 8.03192C3.98398 8.27373 2 10.4139 2 13.0183C2 15.4417 3.71776 17.4632 6 17.9273M6.52042 8.03192C6.67826 8.01687 6.83823 8.00917 7 8.00917C8.12582 8.00917 9.16474 8.38194 10.0005 9.01101", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 21L12 13M12 21C11.2998 21 9.99153 19.0057 9.5 18.5M12 21C12.7002 21 14.0085 19.0057 14.5 18.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Copy01Icon.js
var Copy01Icon = [
  ["path", { d: "M9 15C9 12.1716 9 10.7574 9.87868 9.87868C10.7574 9 12.1716 9 15 9L16 9C18.8284 9 20.2426 9 21.1213 9.87868C22 10.7574 22 12.1716 22 15V16C22 18.8284 22 20.2426 21.1213 21.1213C20.2426 22 18.8284 22 16 22H15C12.1716 22 10.7574 22 9.87868 21.1213C9 20.2426 9 18.8284 9 16L9 15Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M16.9999 9C16.9975 6.04291 16.9528 4.51121 16.092 3.46243C15.9258 3.25989 15.7401 3.07418 15.5376 2.90796C14.4312 2 12.7875 2 9.5 2C6.21252 2 4.56878 2 3.46243 2.90796C3.25989 3.07417 3.07418 3.25989 2.90796 3.46243C2 4.56878 2 6.21252 2 9.5C2 12.7875 2 14.4312 2.90796 15.5376C3.07417 15.7401 3.25989 15.9258 3.46243 16.092C4.51121 16.9528 6.04291 16.9975 9 16.9999", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/FilterHorizontalIcon.js
var FilterHorizontalIcon = [
  ["path", { d: "M3 7H6", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3 17H9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M18 17L21 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M15 7L21 7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M6 7C6 6.06812 6 5.60218 6.15224 5.23463C6.35523 4.74458 6.74458 4.35523 7.23463 4.15224C7.60218 4 8.06812 4 9 4C9.93188 4 10.3978 4 10.7654 4.15224C11.2554 4.35523 11.6448 4.74458 11.8478 5.23463C12 5.60218 12 6.06812 12 7C12 7.93188 12 8.39782 11.8478 8.76537C11.6448 9.25542 11.2554 9.64477 10.7654 9.84776C10.3978 10 9.93188 10 9 10C8.06812 10 7.60218 10 7.23463 9.84776C6.74458 9.64477 6.35523 9.25542 6.15224 8.76537C6 8.39782 6 7.93188 6 7Z", stroke: "currentColor", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M12 17C12 16.0681 12 15.6022 12.1522 15.2346C12.3552 14.7446 12.7446 14.3552 13.2346 14.1522C13.6022 14 14.0681 14 15 14C15.9319 14 16.3978 14 16.7654 14.1522C17.2554 14.3552 17.6448 14.7446 17.8478 15.2346C18 15.6022 18 16.0681 18 17C18 17.9319 18 18.3978 17.8478 18.7654C17.6448 19.2554 17.2554 19.6448 16.7654 19.8478C16.3978 20 15.9319 20 15 20C14.0681 20 13.6022 20 13.2346 19.8478C12.7446 19.6448 12.3552 19.2554 12.1522 18.7654C12 18.3978 12 17.9319 12 17Z", stroke: "currentColor", strokeWidth: "1.5", key: "5" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/FullScreenIcon.js
var FullScreenIcon = [
  ["path", { d: "M15.5 21C16.8956 21 17.5933 21 18.1611 20.8278C19.4395 20.44 20.44 19.4395 20.8278 18.1611C21 17.5933 21 16.8956 21 15.5M21 8.5C21 7.10444 21 6.40666 20.8278 5.83886C20.44 4.56046 19.4395 3.56004 18.1611 3.17224C17.5933 3 16.8956 3 15.5 3M8.5 21C7.10444 21 6.40666 21 5.83886 20.8278C4.56046 20.44 3.56004 19.4395 3.17224 18.1611C3 17.5933 3 16.8956 3 15.5M3 8.5C3 7.10444 3 6.40666 3.17224 5.83886C3.56004 4.56046 4.56046 3.56004 5.83886 3.17224C6.40666 3 7.10444 3 8.5 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Loading03Icon.js
var Loading03Icon = [
  ["path", { d: "M12 3V6", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 18V21", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M21 12L18 12", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M6 12L3 12", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M18.3635 5.63672L16.2422 7.75804", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M7.75804 16.2422L5.63672 18.3635", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "5" }],
  ["path", { d: "M18.3635 18.3635L16.2422 16.2422", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "6" }],
  ["path", { d: "M7.75804 7.75804L5.63672 5.63672", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "7" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/MapsIcon.js
var MapsIcon = [
  ["path", { d: "M5.25345 4.19584L4.02558 4.90813C3.03739 5.48137 2.54329 5.768 2.27164 6.24483C2 6.72165 2 7.30233 2 8.46368V16.6283C2 18.1542 2 18.9172 2.34226 19.3418C2.57001 19.6244 2.88916 19.8143 3.242 19.8773C3.77226 19.9719 4.42148 19.5953 5.71987 18.8421C6.60156 18.3306 7.45011 17.7994 8.50487 17.9435C8.98466 18.009 9.44231 18.2366 10.3576 18.6917L14.1715 20.588C14.9964 20.9982 15.004 21 15.9214 21H18C19.8856 21 20.8284 21 21.4142 20.4013C22 19.8026 22 18.8389 22 16.9117V10.1715C22 8.24423 22 7.2806 21.4142 6.68188C20.8284 6.08316 19.8856 6.08316 18 6.08316H15.9214C15.004 6.08316 14.9964 6.08139 14.1715 5.6712L10.8399 4.01463C9.44884 3.32297 8.75332 2.97714 8.01238 3.00117C7.27143 3.02521 6.59877 3.41542 5.25345 4.19584Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 3L8 17.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M15 6.5L15 20.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/MinusSignIcon.js
var MinusSignIcon = [
  ["path", { d: "M20 12L4 12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/PlusSignIcon.js
var PlusSignIcon = [
  ["path", { d: "M12 4V20M20 12H4", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Refresh01Icon.js
var Refresh01Icon = [
  ["path", { d: "M20.4879 15C19.2524 18.4956 15.9187 21 12 21C7.02943 21 3 16.9706 3 12C3 7.02943 7.02943 3 12 3C15.7292 3 18.9286 5.26806 20.2941 8.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15 9H18C19.4142 9 20.1213 9 20.5607 8.56066C21 8.12132 21 7.41421 21 6V3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Search01Icon.js
var Search01Icon = [
  ["path", { d: "M17 17L21 21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// vora/node_modules/@hugeicons/core-free-icons/dist/esm/Tick02Icon.js
var Tick02Icon = [
  ["path", { d: "M5 14L8.5 17.5L19 6.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// vora/packages/dsh-skill-map/dsh/ui/icons.js
var h = React40.createElement;
function icon(shape, size4) {
  return function(props) {
    return h(HugeiconsIcon, { icon: shape, size: size4, strokeWidth: 1.5, "aria-hidden": !0, ...props });
  };
}
var AppIcon = icon(MapsIcon, 16), AddIcon = icon(Add01Icon, 16), RescanIcon = icon(Refresh01Icon, 16), UpdateIcon = icon(CloudDownloadIcon, 16), SearchIcon = icon(Search01Icon, 14), CloseIcon = icon(Cancel01Icon, 16), SmallCloseIcon = icon(Cancel01Icon, 14), CheckIcon = icon(Tick02Icon, 14), CopyIcon = icon(Copy01Icon, 14), ChevronDownIcon = icon(ArrowDown01Icon, 14), ZoomInIcon = icon(PlusSignIcon, 16), ZoomOutIcon = icon(MinusSignIcon, 16), FitIcon = icon(FullScreenIcon, 16), FilterIcon = icon(FilterHorizontalIcon, 16), SpinnerIcon = icon(Loading03Icon, 16), AlertIcon = icon(AlertCircleIcon, 16);

// vora/packages/dsh-skill-map/dsh/ui/controls.js
var h2 = React41.createElement, PortalContainer = React41.createContext(null), usePortalContainer = () => React41.useContext(PortalContainer), Button = React41.forwardRef(function({ variant = "secondary", size: size4 = "md", busy = !1, disabled = !1, className = "", children, onClick, ...props }, ref) {
  return h2(
    "button",
    {
      ref,
      type: "button",
      ...props,
      className: "skm-button ".concat(className).trim(),
      "data-variant": variant,
      "data-size": size4,
      disabled: disabled && !busy,
      "aria-disabled": busy || void 0,
      "aria-busy": busy || void 0,
      onClick: busy ? void 0 : onClick
    },
    h2("span", { className: "skm-button-label" }, children),
    busy ? h2("span", { className: "skm-button-spinner" }, h2(SpinnerIcon, { className: "skm-spin" })) : null
  );
}), IconButton = React41.forwardRef(function({ label, keys, children, className = "", size: size4 = "md", busy = !1, side = "bottom", onClick, ...props }, ref) {
  let container = usePortalContainer();
  return h2(
    dist_exports8.Root,
    null,
    h2(dist_exports8.Trigger, { asChild: !0 }, h2("button", {
      ref,
      type: "button",
      className: "skm-icon-button ".concat(className).trim(),
      "data-size": size4,
      "aria-label": label,
      "aria-busy": busy || void 0,
      onClick: busy ? void 0 : onClick,
      ...props
    }, busy ? h2(SpinnerIcon, { className: "skm-spin" }) : children)),
    h2(dist_exports8.Portal, { container }, h2(dist_exports8.Content, { className: "skm-tooltip", side, sideOffset: 6, collisionPadding: 8 }, label, keys ? h2("kbd", { className: "skm-kbd" }, keys) : null))
  );
});
function SkillMapSelect({ label, value, options: options2, onValueChange }) {
  let container = usePortalContainer(), current = options2.find((option) => option.value === value);
  return h2(
    dist_exports5.Root,
    { value, onValueChange },
    h2(
      dist_exports5.Trigger,
      { className: "skm-select-trigger", "aria-label": label },
      h2(dist_exports5.Value, null, current?.label),
      h2(dist_exports5.Icon, { asChild: !0 }, h2(ChevronDownIcon, { className: "skm-chevron" }))
    ),
    h2(
      dist_exports5.Portal,
      { container },
      h2(
        dist_exports5.Content,
        { className: "skm-menu skm-select-content", position: "popper", align: "end", sideOffset: 6, collisionPadding: 12 },
        h2(dist_exports5.Viewport, null, options2.map((option) => h2(
          dist_exports5.Item,
          { key: option.value, value: option.value, className: "skm-menu-item" },
          h2(dist_exports5.ItemText, null, option.label),
          h2(dist_exports5.ItemIndicator, { className: "skm-menu-check" }, h2(CheckIcon))
        )))
      )
    )
  );
}
function Chip({ pressed, children, className = "", ...props }) {
  return h2("button", { type: "button", className: "skm-chip ".concat(className).trim(), "aria-pressed": pressed, ...props }, children);
}

// vora/packages/dsh-skill-map/dsh/ui/engine/core.js
var A = {};
function reset() {
  Object.assign(A, {
    data: null,
    byId: /* @__PURE__ */ new Map(),
    groupKey: "purpose",
    visible: () => !0,
    picked: [],
    hover: null,
    view: null,
    st: /* @__PURE__ */ new Map(),
    C: {},
    g: null,
    dt: 16,
    now: 0,
    busy: !1,
    night: !0,
    dpr: 1,
    box: { w: 1, h: 1 },
    inset: { l: 0, t: 0, r: 0, b: 0 },
    wake() {
    }
  });
}
reset();
var calm = matchMedia("(prefers-reduced-motion: reduce)").matches, W = () => A.box.w, H = () => A.box.h;
var FONT = '"Avenir Next","PingFang SC","Microsoft YaHei",sans-serif', installed = (s) => s.agents.length > 0;
var area = () => A.inset;
function glide(o, k, to, speed = 110) {
  let d = to - o[k];
  if (calm || Math.abs(d) < 15e-4) {
    o[k] = to;
    return;
  }
  o[k] += d * (1 - Math.exp(-A.dt / speed)), A.busy = !0;
}
function rgb(L, c, h7) {
  let a = c * Math.cos(h7 * Math.PI / 180), b = c * Math.sin(h7 * Math.PI / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => Math.max(0, Math.min(1, v <= 31308e-7 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
}
var css = (v, a = 1) => "rgba(".concat(v.map((x) => Math.round(x * 255)).join(","), ",").concat(a, ")"), HUES = [350, 62, 292, 150, 240, 98, 24, 195], LIFT = { 98: 0.05, 62: 0.02, 292: -0.03, 240: -0.01 }, cache = /* @__PURE__ */ new Map(), clearTones = () => cache.clear();
function tone(name, key = A.groupKey, shift4 = 0) {
  let id = key + "|" + name + "|" + shift4 + "|" + A.night;
  if (cache.has(id)) return cache.get(id);
  let all = A.data[key + "s"].filter((n2) => n2 !== "\u5176\u4ED6" && n2 !== "\u5F85\u786E\u8BA4"), i = all.indexOf(name), h7 = i < 0 ? 230 : i < HUES.length ? HUES[i] : (i * 137.5 + 20) % 360, flat = i < 0 ? 0.16 : 1, up = (LIFT[h7] || 0) + shift4, n = A.night, lit = n ? rgb(0.79 + up, 0.135 * flat, h7) : rgb(0.53 + up * 0.6, 0.14 * flat, h7), t = {
    h: h7,
    rgb: lit,
    lit: css(lit),
    glow: (a) => css(lit, a),
    edge: css(n ? rgb(0.57 + up, 0.115 * flat, h7) : rgb(0.38, 0.1 * flat, h7)),
    ink: css(n ? rgb(0.22, 0.045 * flat, h7) : [1, 1, 1]),
    land: css(n ? rgb(0.345 + shift4 * 0.5, 0.05 * flat, h7) : rgb(0.875 + shift4 * 0.4, 0.04 * flat, h7)),
    landEdge: css(n ? rgb(0.265, 0.04 * flat, h7) : rgb(0.78, 0.05 * flat, h7)),
    soft: css(n ? rgb(0.8, 0.045 * flat, h7) : rgb(0.4, 0.06 * flat, h7)),
    shore: css(n ? rgb(0.275, 0.032 * flat, h7) : rgb(0.94, 0.022 * flat, h7)),
    dimRgb: n ? rgb(0.5, 0.06 * flat, h7) : rgb(0.68, 0.07 * flat, h7)
  };
  return cache.set(id, t), t;
}
var toneOf = (s) => tone(s[A.groupKey]);
function groups(list) {
  return A.data[A.groupKey + "s"].map((name) => ({ name, items: list.filter((s) => s[A.groupKey] === name) })).filter((x) => x.items.length).sort((a, b) => b.items.length - a.items.length);
}
function families(items) {
  let m = /* @__PURE__ */ new Map();
  for (let s of items)
    m.has(s.family) || m.set(s.family, []), m.get(s.family).push(s);
  return [...m].map(([key, list]) => ({ key, hub: list.find((s) => s.id === key) || null, list: list.sort((a, b) => (b.id === key) - (a.id === key) || a.name.localeCompare(b.name)) })).sort((a, b) => b.list.length - a.list.length || a.key.localeCompare(b.key));
}
function planar(min2, max2) {
  let cam = { x: 0, y: 0, k: 1, tx: 0, ty: 0, tk: 1 };
  return {
    cam,
    zooms: !0,
    screen: (x, y) => [(x - cam.x) * cam.k + W() / 2, (y - cam.y) * cam.k + H() / 2],
    world: (x, y) => [(x - W() / 2) / cam.k + cam.x, (y - H() / 2) / cam.k + cam.y],
    step() {
      glide(cam, "x", cam.tx), glide(cam, "y", cam.ty), glide(cam, "k", cam.tk);
    },
    pan(dx, dy) {
      cam.tx = cam.x -= dx / cam.k, cam.ty = cam.y -= dy / cam.k, cam.tk = cam.k;
    },
    wheel(dx, dy) {
      cam.tx += dx / cam.k, cam.ty += dy / cam.k;
    },
    zoom(f, px = W() / 2, py = H() / 2) {
      let k = Math.max(min2, Math.min(max2, cam.tk * f)), wx = (px - W() / 2) / cam.tk + cam.tx, wy = (py - H() / 2) / cam.tk + cam.ty;
      cam.tk = k, cam.tx = wx - (px - W() / 2) / k, cam.ty = wy - (py - H() / 2) / k;
    },
    frame([x0, y0, x1, y1], now, top = max2) {
      let a = area(), k = Math.max(min2, Math.min(top, (W() - a.l - a.r) / (x1 - x0), (H() - a.t - a.b) / (y1 - y0)));
      cam.tk = k, cam.tx = (x0 + x1) / 2 - (a.l - a.r) / 2 / k, cam.ty = (y0 + y1) / 2 - (a.t - a.b) / 2 / k, (now || calm) && Object.assign(cam, { x: cam.tx, y: cam.ty, k });
    },
    center(x, y, k) {
      let a = area();
      cam.tk = Math.max(cam.tk, k), cam.tx = x - (a.l - a.r) / 2 / cam.tk, cam.ty = y - (a.t - a.b) / 2 / cam.tk;
    }
  };
}

// vora/packages/dsh-skill-map/dsh/ui/engine/layout.js
var DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]], toXY = (q, r) => [Math.sqrt(3) * (q + r / 2), 1.5 * r];
function nearCells(n) {
  let out = [];
  for (let q = -n; q <= n; q++) for (let r = Math.max(-n, -q - n); r <= Math.min(n, -q + n); r++) out.push([q, r]);
  return out;
}
var AROUND = nearCells(60).map(([q, r]) => {
  let [x, y] = toXY(q, r);
  return { x, y };
}), BLOB = nearCells(14).map(([q, r]) => {
  let [x, y] = toXY(q, r), a = Math.atan2(y, x);
  return { q, r, d: Math.hypot(x * 0.86, y) * (1 + 0.07 * Math.sin(a * 3 + 1)) };
}).sort((a, b) => a.d - b.d), family = (name) => name.toLowerCase().split("-")[0];
function grow(items) {
  let cells = BLOB.slice(0, items.length), size4 = /* @__PURE__ */ new Map();
  for (let s of items) size4.set(family(s.name), (size4.get(family(s.name)) || 0) + 1);
  let order2 = [...items].sort((a, b) => size4.get(family(b.name)) - size4.get(family(a.name)) || family(a.name).localeCompare(family(b.name)) || a.name.localeCompare(b.name)), free = new Map(cells.map((c) => [c.q + "," + c.r, c])), placed = [], last = null, mine = [];
  for (let s of order2) {
    let f = family(s.name);
    f !== last && (mine = [], last = f);
    let best = null, score = 1 / 0;
    for (let c of free.values()) {
      let touch = DIRS.filter(([q, r]) => mine.some((m) => m.q === c.q + q && m.r === c.r + r)).length, open = DIRS.filter(([q, r]) => free.has(c.q + q + "," + (c.r + r))).length, v = (mine.length ? -touch * 10 : 0) + open * 0.8 - c.d * 0.05;
      v < score && (score = v, best = c);
    }
    free.delete(best.q + "," + best.r), mine.push(best), placed.push({ id: s.id, q: best.q, r: best.r });
  }
  return placed;
}
function layout(skills, key, order2, stretch2 = 1.6) {
  let around = AROUND.map((o) => ({ ...o, d: Math.hypot(o.x, o.y * stretch2) })).sort((a, b) => a.d - b.d), groups2 = order2.map((name) => ({ name, items: skills.filter((s) => s[key] === name) })).filter((g) => g.items.length);
  groups2.sort((a, b) => b.items.length - a.items.length);
  let taken = [], tiles2 = /* @__PURE__ */ new Map(), islands2 = [];
  for (let g of groups2) {
    let land = grow(g.items).map((c) => {
      let [x, y] = toXY(c.q, c.r);
      return { ...c, x, y };
    }), top = Math.min(...land.map((c) => c.y)), half = Math.max(3.2, g.name.length * 0.95), label = [];
    for (let x = -half; x <= half; x += 1.6) label.push({ x, y: top - 2.6 });
    let shape = [...land, ...label], spot = around.find((o) => shape.every((c) => taken.every((t) => {
      let dx = t.x - c.x - o.x, dy = t.y - c.y - o.y;
      return dx * dx + dy * dy > 19;
    }))) || around.at(-1);
    for (let c of shape) taken.push({ x: c.x + spot.x, y: c.y + spot.y });
    for (let c of land) tiles2.set(c.id, { x: c.x + spot.x, y: c.y + spot.y, island: g.name });
    islands2.push({ name: g.name, count: g.items.length, x: spot.x, y: top + spot.y - 2.3 });
  }
  return { tiles: tiles2, islands: islands2 };
}
function settle(tiles2, skills, key) {
  let next = /* @__PURE__ */ new Map();
  for (let s of skills) {
    let t = tiles2.get(s.id);
    t && t.island === s[key] && next.set(s.id, t);
  }
  for (let s of skills) {
    if (next.has(s.id)) continue;
    let all = [...next.values()], home = all.filter((t) => t.island === s[key]);
    if (!home.length) return null;
    let cx = home.reduce((n, t) => n + t.x, 0) / home.length, cy = home.reduce((n, t) => n + t.y, 0) / home.length, best = null, score = 1 / 0;
    for (let t of home) for (let d of DIRS) {
      let [dx, dy] = toXY(...d), x = t.x + dx, y = t.y + dy;
      if (all.some((o) => {
        let v2 = Math.hypot(o.x - x, o.y - y);
        return v2 < 1 || o.island !== s[key] && v2 < 3;
      })) continue;
      let v = Math.hypot(x - cx, y - cy);
      v < score && (score = v, best = { x, y, island: s[key] });
    }
    if (!best) return null;
    next.set(s.id, best);
  }
  let islands2 = [...new Set([...next.values()].map((t) => t.island))].map((name) => {
    let land = [...next.values()].filter((t) => t.island === name), top = Math.min(...land.map((t) => t.y));
    return { name, count: land.length, x: land.reduce((n, t) => n + t.x, 0) / land.length, y: top - 2.3 };
  });
  return { tiles: next, islands: islands2 };
}

// vora/packages/dsh-skill-map/dsh/ui/engine/views/hex.js
var p = planar(7, 110), tiles = /* @__PURE__ */ new Map(), sprites = /* @__PURE__ */ new Map(), islands = [], CORNERS = [...Array(6)].map((_, i) => [Math.sin(i * Math.PI / 3), -Math.cos(i * Math.PI / 3)]);
function hex(x, y, r, round2, fresh = !0) {
  let g = A.g;
  fresh && g.beginPath();
  for (let i = 0; i < 6; i++) {
    let a = CORNERS[(i + 5) % 6], c = CORNERS[i], n = CORNERS[(i + 1) % 6];
    g[i ? "lineTo" : "moveTo"](x + (c[0] + (a[0] - c[0]) * round2) * r, y + (c[1] + (a[1] - c[1]) * round2) * r), g.quadraticCurveTo(x + c[0] * r, y + c[1] * r, x + (c[0] + (n[0] - c[0]) * round2) * r, y + (c[1] + (n[1] - c[1]) * round2) * r);
  }
  g.closePath();
}
function glow(t) {
  if (!sprites.has(t.lit)) {
    let c = document.createElement("canvas");
    c.width = c.height = 128;
    let x = c.getContext("2d"), r = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    for (let [at2, a] of [[0, 0.5], [0.3, 0.24], [0.6, 0.07], [1, 0]]) r.addColorStop(at2, t.glow(a));
    x.fillStyle = r, x.fillRect(0, 0, 128, 128), sprites.set(t.lit, c);
  }
  return sprites.get(t.lit);
}
function nameLines(name, width2) {
  let out = [], line = "";
  for (let part of name.split(/(?<=-)/))
    line && A.g.measureText(line + part).width > width2 ? (out.push(line), line = part) : line += part;
  return out.push(line), out.length > 4 ? [...out.slice(0, 3), "\u2026"] : out;
}
var stretch = () => Math.max(0.55, Math.min(1.7, (W() - 260) / (H() - 96))), hex_default = {
  ...p,
  id: "hex",
  name: "\u8702\u5DE2",
  keeps: !0,
  icon: '<path d="M10 2.500l6.500 3.750v7.500L10 17.500l-6.500-3.750v-7.500z"/>',
  build(how) {
    let still = new Map([...tiles].map(([id, t]) => [id, { x: t.tx, y: t.ty, island: t.island }])), next = how === "data" && tiles.size && settle(still, A.data.skills, A.groupKey) || layout(A.data.skills, A.groupKey, A.data[A.groupKey + "s"], stretch()), now = performance.now();
    for (let [id, t] of next.tiles) {
      let old = tiles.get(id), far = old && Math.hypot(old.tx - t.x, old.ty - t.y) > 0.01;
      tiles.set(id, { x: old?.x ?? t.x, y: old?.y ?? t.y, tx: t.x, ty: t.y, island: t.island, sx: old?.x ?? t.x, sy: old?.y ?? t.y, t0: far ? now + Math.random() * 220 : old?.t0 ?? -1e9 });
    }
    for (let id of tiles.keys()) next.tiles.has(id) || tiles.delete(id);
    islands = next.islands, this.islands = islands;
  },
  fit(now) {
    let t = [...tiles.values()], xs = t.map((a) => a.tx), ys = t.map((a) => a.ty);
    p.frame([Math.min(...xs) - 1.5, Math.min(...ys) - 4, Math.max(...xs) + 1.5, Math.max(...ys) + 1.5], now);
  },
  focus(id) {
    let t = tiles.get(id);
    t && p.center(t.tx, t.ty, 52);
  },
  at(id) {
    let t = tiles.get(id);
    return t && [...p.screen(t.x, t.y), p.cam.k * 1.15];
  },
  hit(px, py) {
    let [x, y] = p.world(px, py), best = null, d = 0.9;
    for (let [id, t] of tiles) {
      let v = Math.hypot(t.x - x, t.y - y);
      v < d && (d = v, best = id);
    }
    return best && { id: best };
  },
  draw() {
    let { g, C } = A, R = p.cam.k, list = [];
    p.step();
    for (let [id, t] of tiles) {
      let s = A.byId.get(id);
      if (!s) continue;
      let q = calm ? 1 : Math.max(0, Math.min(1, (A.now - t.t0) / 620));
      q < 1 && (A.busy = !0);
      let e = q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2;
      t.x = t.sx + (t.tx - t.sx) * e, t.y = t.sy + (t.ty - t.sy) * e, t.fly = Math.sin(q * Math.PI);
      let [x, y] = p.screen(t.x, t.y);
      x > -3 * R && y > -3 * R && x < W() + 3 * R && y < H() + 3 * R && list.push({ id, s, t, x, y, st: A.st.get(id), c: toneOf(s) });
    }
    for (let [k, r] of [["shelf1", 2.75], ["shelf2", 1.95]]) {
      g.beginPath();
      for (let o of list) hex(o.x, o.y, r * R, 0.3, !1);
      g.fillStyle = C[k], g.fill();
    }
    for (let o of list)
      g.fillStyle = o.c.shore, hex(o.x, o.y, 1.3 * R, 0.3), g.fill();
    if (A.night) {
      g.globalCompositeOperation = "lighter";
      for (let o of list) {
        let a = o.st.lit * o.st.dim;
        if (a > 0.02) {
          g.globalAlpha = a * 0.42;
          let z = R * 5;
          g.drawImage(glow(o.c), o.x - z / 2, o.y - z / 2, z, z);
        }
      }
      g.globalCompositeOperation = "source-over", g.globalAlpha = 1;
    }
    list.sort((a, b) => a.st.lift + a.t.fly - (b.st.lift + b.t.fly) || a.y - b.y);
    for (let { id, s, t, x, y: y0, st, c } of list) {
      let r = R * 0.9, y = y0 - (st.lift * 0.13 + t.fly * 0.5) * R, deep = R * 0.11, show = 0.16 + 0.84 * st.dim, face = (color, at2, a) => {
        g.globalAlpha = a, g.fillStyle = color, hex(x, at2, r, 0.22), g.fill();
      };
      if (face(c.landEdge, y0 + deep, show), st.lit > 0.01 && face(c.edge, y0 + deep, show * st.lit), face(c.land, y, show), st.lit > 0.01 && face(c.lit, y, show * st.lit), g.globalAlpha = show, s.orphan && (hex(x, y, r * 0.8, 0.22), g.setLineDash([R * 0.16, R * 0.14]), g.lineWidth = Math.max(1, R * 0.045), g.strokeStyle = c.edge, g.stroke(), g.setLineDash([])), s.variants > 1 && (g.beginPath(), g.arc(x, y - r * 0.58, Math.max(2, R * 0.115), 0, 7), g.fillStyle = C.mark, g.fill(), R > 16 && (g.lineWidth = R * 0.05, g.strokeStyle = c.ink, g.stroke())), A.picked.includes(id) && (hex(x, y, r, 0.22), g.lineWidth = 2.5, g.strokeStyle = C.ink, g.stroke()), R > 33) {
        let fs = Math.min(15, R * 0.27);
        g.globalAlpha = show * Math.min(1, (R - 33) / 8), g.font = "600 ".concat(fs, "px ").concat(FONT), g.textAlign = "center", g.textBaseline = "middle", g.fillStyle = st.lit > 0.5 ? c.ink : C.ink;
        let lines = nameLines(s.name, R * 1.36);
        lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * fs * 1.14 + R * 0.06, R * 1.42));
      }
    }
    g.globalAlpha = 1;
  }
};

// vora/packages/dsh-skill-map/dsh/ui/engine/views/mind.js
var p2 = planar(0.35, 2.4), nodes = /* @__PURE__ */ new Map(), opened = /* @__PURE__ */ new Map(), ROW = 29, box = [0, 0, 1, 1], auto = !1, order = [], width = (t, size4, w) => (A.g.font = "".concat(w, " ").concat(size4, "px ").concat(FONT), A.g.measureText(t).width), isOpen = (key) => opened.has(key) ? opened.get(key) : auto;
function build(how) {
  let list = A.data.skills.filter(A.visible);
  auto = list.length <= 45, how === "filter" && opened.clear();
  let root = { key: "root", text: "".concat(list.length, " \u4E2A\u6280\u80FD"), kind: "root", kids: [], ids: list.map((s) => s.id) };
  for (let grp of groups(list)) {
    let key = A.groupKey + "|" + grp.name, n = { key, text: grp.name, kind: "group", name: grp.name, kids: [], ids: grp.items.map((s) => s.id) }, single = [], leaf = (s) => ({ key: s.id, text: s.name, kind: "leaf", name: grp.name, id: s.id, kids: [], ids: [s.id] });
    for (let f of families(grp.items)) {
      if (f.list.length < 2) {
        single.push(...f.list);
        continue;
      }
      let rest = f.hub ? f.list.slice(1) : f.list;
      n.kids.push({ key: f.hub ? f.hub.id : key + "|" + f.key, text: f.hub ? f.hub.name : f.key + " \u7CFB\u5217", kind: "family", name: grp.name, id: f.hub?.id, all: rest.map(leaf), ids: f.list.map((s) => s.id), fold: key + "|" + f.key });
    }
    single.length && n.kids.push(...n.kids.length && single.length > 2 ? [{ key: key + "|\u5355\u4E2A", text: "\u5355\u4E2A\u7684", kind: "family", name: grp.name, all: single.sort((a, b) => installed(b) - installed(a) || a.name.localeCompare(b.name)).map(leaf), ids: single.map((s) => s.id), fold: key + "|\u5355\u4E2A" }] : single.map(leaf));
    for (let k of n.kids) k.all && (k.kids = isOpen(k.fold) ? k.all : []);
    root.kids.push(n);
  }
  let size4 = (n) => n.h = n.kids.length ? n.kids.reduce((t, k) => t + size4(k), 0) + (n.kind === "group" ? 16 : n.kind === "family" ? 8 : 0) : ROW, measure = (n) => {
    n.w = n.kind === "root" ? width(n.text, 18, 600) + 44 : n.kind === "group" ? width(n.text, 15, 600) + 30 : width(n.text, 13.5, n.kind === "family" ? 600 : 500) + (n.kind === "family" ? 22 : 18), n.kids.forEach(measure);
  };
  measure(root), root.kids.forEach(size4);
  let sides2 = [[], []], sum = [0, 0];
  for (let k of [...root.kids].sort((a, b) => b.h - a.h)) {
    let i = sum[0] <= sum[1] ? 0 : 1;
    sides2[i].push(k), sum[i] += k.h;
  }
  let before = new Map([...nodes].map(([k, n]) => [k, [n.tx, n.ty]])), live = /* @__PURE__ */ new Set();
  order = [];
  let put = (n, x, y, dir, up) => {
    live.add(n.key), order.push(n.key);
    let o = nodes.get(n.key);
    nodes.set(n.key, { x: o?.x ?? up?.x ?? 0, y: o?.y ?? up?.y ?? 0, a: o?.a ?? 0, ...n, tx: x, ty: y, dir, up: up?.key, on: 1 });
    let me = nodes.get(n.key), at2 = y - n.kids.reduce((t, k) => t + k.h, 0) / 2, gap = n.kind === "root" ? 90 : n.kind === "group" ? 52 : 62;
    for (let k of n.kids) {
      let d = k.side ?? dir;
      put(k, x + d * ((n.kind === "root" ? n.w / 2 : n.w) + gap), at2 + k.h / 2, d, me), at2 += k.h;
    }
  }, kids = root.kids;
  root.kids = [], put(root, 0, 0, 1, null);
  let r = nodes.get("root");
  sides2.forEach((s, i) => {
    s.sort((a, b) => kids.indexOf(a) - kids.indexOf(b));
    let at2 = -sum[i] / 2;
    for (let k of s)
      put(k, (i ? -1 : 1) * (root.w / 2 + 90), at2 + k.h / 2, i ? -1 : 1, r), at2 += k.h;
  });
  for (let [k, n] of nodes) if (!live.has(k)) {
    n.on = 0;
    let u = nodes.get(n.up);
    u && (n.tx = u.tx + u.dir * u.w * 0.5, n.ty = u.ty);
  }
  let on = [...nodes.values()].filter((n) => n.on), edge = (n) => n.x0 = n.kind === "root" ? n.tx - n.w / 2 : n.dir > 0 ? n.tx : n.tx - n.w - 26;
  if (box = [Math.min(...on.map(edge)), Math.min(...on.map((n) => n.ty)) - 22, Math.max(...on.map((n) => edge(n) + n.w + 26)), Math.max(...on.map((n) => n.ty)) + 22], how === "enter") for (let n of nodes.values()) Object.assign(n, { x: 0, y: 0, a: 0 });
  return before;
}
var rect = (n) => [n.kind === "root" ? n.x - n.w / 2 : n.dir > 0 ? n.x : n.x - n.w, n.y - (n.kind === "root" ? 22 : n.kind === "group" ? 16 : 12.5), n.w, n.kind === "root" ? 44 : n.kind === "group" ? 32 : 25], badge = (n) => [n.x + n.dir * (n.w + 13), n.y], mind_default = {
  ...p2,
  id: "mind",
  name: "\u601D\u7EF4\u5BFC\u56FE",
  build,
  icon: '<rect x="2.500" y="8" width="5" height="4" rx="1.500"/><path d="M7.500 10h3M10.500 10c2 0 1-5.500 3.500-5.500h3M10.500 10h6.500M10.500 10c2 0 1 5.500 3.500 5.500h3"/>',
  fit(now) {
    let a = area(), tall = box[3] - box[1];
    (H() - a.t - a.b) / tall > 0.62 ? p2.frame(box, now, 1.15) : p2.frame([box[0], -(H() - a.t - a.b) / 1.6, box[2], (H() - a.t - a.b) / 1.6], now, 1);
  },
  focus(id) {
    let s = A.byId.get(id), n = nodes.get(id);
    if (!n?.on) {
      let f = [...nodes.values()].find((x) => x.on && x.kind === "family" && x.ids.includes(id));
      if (!f || !s) return;
      opened.set(f.fold, !0), build(), n = nodes.get(id);
    }
    n && p2.center(n.tx + n.dir * n.w / 2, n.ty, 1);
  },
  toggle(key) {
    let n = [...nodes.values()].find((x2) => x2.fold === key), x = n.tx, y = n.ty;
    opened.set(key, !isOpen(key)), build();
    let m = nodes.get(n.key);
    p2.cam.tx += m.tx - x, p2.cam.ty += m.ty - y;
  },
  at(id) {
    let n = nodes.get(id) || [...nodes.values()].find((x2) => x2.on && x2.kind === "family" && x2.ids.includes(id));
    if (!n) return null;
    let [x, y, w, h7] = rect(n);
    return [...p2.screen(x + w / 2, y + h7 / 2), h7 / 2 * p2.cam.k + 8];
  },
  hit(px, py) {
    let [x, y] = p2.world(px, py);
    for (let key of order) {
      let n = nodes.get(key);
      if (!n?.on) continue;
      if (n.all) {
        let [bx, by] = badge(n);
        if (Math.hypot(bx - x, by - y) < 14) return { toggle: n.fold };
      }
      let [a, b, w, h7] = rect(n);
      if (x >= a && x <= a + w && y >= b - 1 && y <= b + h7 + 1) return n.id ? { id: n.id } : n.kind === "family" ? { toggle: n.fold } : { ids: n.ids, title: n.kind === "root" ? "\u5168\u90E8" : n.text, quiet: !0 };
    }
    return null;
  },
  draw() {
    let { g, C } = A;
    p2.step();
    let { cam } = p2;
    g.save(), g.translate(...p2.screen(0, 0)), g.scale(cam.k, cam.k);
    for (let [k, n] of nodes)
      glide(n, "x", n.tx, 120), glide(n, "y", n.ty, 120), glide(n, "a", n.on, n.on ? 160 : 80), !n.on && n.a < 0.02 && nodes.delete(k);
    let list = [...nodes.values()], focusId = A.hover?.id || (A.picked.length === 1 ? A.picked[0] : null), trail = /* @__PURE__ */ new Set();
    for (let n = nodes.get(focusId); n; n = nodes.get(n.up)) trail.add(n.key);
    g.lineCap = "round";
    for (let n of list) {
      let u = nodes.get(n.up);
      if (!u) continue;
      let c = tone(n.name), x0 = u.kind === "root" ? u.x + n.dir * u.w / 2 : u.x + n.dir * (u.w + (u.all ? 24 : 0)), x1 = n.x, m = (x0 + x1) / 2, hot = trail.has(n.key);
      g.globalAlpha = n.a * (hot ? 1 : u.kind === "root" ? 0.85 : 0.5), g.strokeStyle = c.lit, g.lineWidth = u.kind === "root" ? 3.5 : hot ? 2.2 : 1.5, g.beginPath(), g.moveTo(x0, u.y), g.bezierCurveTo(m, u.y, m, n.y, x1, n.y), g.stroke();
    }
    let me = nodes.get(focusId), s = A.byId.get(focusId);
    if (me && s) for (let o of list) {
      let os = o.id && A.byId.get(o.id);
      if (!os || o === me || o.up === me.key || me.up === o.key || !(s.refs.includes(o.id) || os.refs.includes(s.id))) continue;
      let a = rect(me), b = rect(o), ax = a[0] + a[2] / 2, bx = b[0] + b[2] / 2, bow = 60 + Math.abs(me.y - o.y) * 0.18;
      g.globalAlpha = 0.7, g.strokeStyle = C.ink2, g.lineWidth = 1.2, g.setLineDash([4, 4]), g.beginPath(), g.moveTo(ax, me.y), g.bezierCurveTo(ax + me.dir * bow, me.y, bx + o.dir * bow, o.y, bx, o.y), g.stroke(), g.setLineDash([]);
    }
    for (let n of list) {
      let [x, y, w, h7] = rect(n), c = n.kind === "root" ? null : tone(n.name), sk = A.byId.get(n.id), st = sk && A.st.get(n.id), lit = sk ? installed(sk) : n.kind === "group", lift = st?.lift || 0;
      if (g.globalAlpha = n.a, n.kind === "root" || n.kind === "group")
        g.fillStyle = c ? c.lit : C.ink, g.beginPath(), g.roundRect(x, y, w, h7, n.kind === "root" ? 14 : 10), g.fill();
      else if (g.fillStyle = C.plate, g.beginPath(), g.roundRect(x, y, w, h7, 8), g.fill(), (n.kind === "family" || lift > 0.02) && (g.globalAlpha = n.a * (n.kind === "family" ? 1 : lift), g.fillStyle = lift > 0.02 ? c.landEdge : c.shore, g.fill(), g.globalAlpha = n.a), n.kind === "family" && (g.strokeStyle = c.land, g.lineWidth = 1, g.stroke()), sk) {
        let dx = n.dir > 0 ? x + 8 : x + w - 8;
        n.kind === "leaf" && (g.fillStyle = lit ? c.lit : c.land, g.beginPath(), g.arc(dx, n.y, 3.6, 0, 7), g.fill()), sk.variants > 1 && (g.fillStyle = C.mark, g.beginPath(), g.arc(n.dir > 0 ? x + w - 1 : x + 1, y + 3, 2.6, 0, 7), g.fill());
      }
      A.picked.includes(n.id) && (g.strokeStyle = C.ink, g.lineWidth = 2, g.beginPath(), g.roundRect(x, y, w, h7, 8), g.stroke());
      let leaf = n.kind === "leaf", size4 = n.kind === "root" ? 18 : n.kind === "group" ? 15 : 13.5;
      if (g.font = "".concat(leaf ? 500 : 600, " ").concat(size4, "px ").concat(FONT), g.textBaseline = "middle", g.textAlign = leaf ? n.dir > 0 ? "left" : "right" : "center", g.fillStyle = n.kind === "root" ? C.onInk : n.kind === "group" ? c.ink : sk && !lit ? C.ink3 : C.ink, g.fillText(n.text, leaf ? n.dir > 0 ? x + 17 : x + w - 17 : x + w / 2, n.y + 0.5), n.all) {
        let [bx, by] = badge(n), over = A.hover?.toggle === n.fold, t = isOpen(n.fold) ? "\u2212" : String(n.all.length);
        g.fillStyle = over ? c.lit : c.land, g.beginPath(), g.arc(bx, by, 10.5, 0, 7), g.fill(), g.fillStyle = over ? c.ink : C.ink, g.textAlign = "center", g.font = "600 11.5px ".concat(FONT), g.fillText(t, bx, by + 0.5);
      }
    }
    g.restore(), g.globalAlpha = 1;
  }
};

// vora/packages/dsh-skill-map/dsh/ui/engine/stage.js
var VIEWS = [hex_default, mind_default], summary = (s) => s.note || s.description || "\u8FD8\u6CA1\u6709\u8BF4\u660E", COLORS = { ink: "--skm-t1", ink2: "--skm-t2", ink3: "--skm-t3", mark: "--skm-warn", plate: "--skm-surface", onInk: "--skm-on-primary", shelf1: "--skm-shelf1", shelf2: "--skm-shelf2" };
function readColors(probe) {
  let pixel = document.createElement("canvas").getContext("2d", { willReadFrequently: !0 }), out = {};
  for (let [key, name] of Object.entries(COLORS)) {
    probe.style.color = "var(".concat(name, ")"), pixel.clearRect(0, 0, 1, 1), pixel.fillStyle = getComputedStyle(probe).color, pixel.fillRect(0, 0, 1, 1);
    let [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    out[key] = "rgba(".concat(r, ",").concat(g, ",").concat(b, ",").concat((a / 255).toFixed(3), ")"), key === "ink" && (out.night = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.5);
  }
  return out;
}
function mountStage(els, hooks) {
  reset();
  let { box: box2, map: cv, fly: overlay, names, peek, probe } = els, g = cv.getContext("2d");
  A.g = g;
  let raf = 0, last = 0, flight = null, disposed = !1, mouse = [0, 0], over = !1, touches = /* @__PURE__ */ new Map(), drag = null, wake = () => {
    !raf && !disposed && (raf = requestAnimationFrame(frame));
  };
  A.wake = wake;
  function colors() {
    let { night, ...C } = readColors(probe);
    A.C = C, A.night = night, clearTones(), A.themed = !0;
  }
  function size4() {
    let r = box2.getBoundingClientRect();
    A.box = { w: Math.max(1, r.width), h: Math.max(1, r.height) }, A.dpr = Math.min(devicePixelRatio || 1, 2);
    for (let c of [cv, overlay])
      c.width = A.box.w * A.dpr, c.height = A.box.h * A.dpr;
  }
  function frame(now) {
    if (raf = 0, !(!A.data || !A.view || disposed)) {
      A.dt = Math.min(50, now - (last || now)) || 16, last = now, A.now = now, A.busy = !1;
      for (let s of A.data.skills) {
        let st = A.st.get(s.id);
        glide(st, "lit", installed(s) ? 1 : 0, 160), glide(st, "dim", A.visible(s) ? 1 : 0, 90), glide(st, "lift", s.id === A.hover?.id || A.picked.includes(s.id) ? 1 : 0, 70);
      }
      if (A.moving = A.busy || A.themed, A.themed = !1, g.setTransform(A.dpr, 0, 0, A.dpr, 0, 0), g.globalAlpha = 1, g.clearRect(0, 0, W(), H()), A.view.draw(), placeNames(), fly(now), placePeek(), A.busy) return wake();
      last = 0, over && !touches.size && setHover(A.view.hit(...mouse));
    }
  }
  function fly(now) {
    if (!flight) return;
    let o = overlay.getContext("2d");
    o.setTransform(A.dpr, 0, 0, A.dpr, 0, 0), o.clearRect(0, 0, W(), H());
    let t = (now - flight.t) / 620;
    if (cv.style.opacity = Math.max(0, Math.min(1, (t - 0.45) / 0.5)), t >= 1.15) {
      flight = null, cv.style.opacity = "";
      return;
    }
    A.busy = !0;
    for (let d of flight.dots) {
      let p3 = Math.max(0, Math.min(1, t * 1.15 - d.lag)), e = p3 < 0.5 ? 4 * p3 * p3 * p3 : 1 - (-2 * p3 + 2) ** 3 / 2, to = A.view.at(d.id) || d.from, x = d.from[0] + (to[0] - d.from[0]) * e, y = d.from[1] + (to[1] - d.from[1]) * e;
      x < -20 || y < -20 || x > W() + 20 || y > H() + 20 || (o.globalAlpha = Math.min(1, t * 8) * Math.max(0, 1 - Math.max(0, t - 0.75) / 0.4) * d.a, o.fillStyle = d.color, o.beginPath(), o.arc(x, y, d.r, 0, 7), o.fill());
    }
  }
  function renderNames() {
    if (names.replaceChildren(), names.hidden = A.view?.id !== "hex", !names.hidden)
      for (let island of hex_default.islands) {
        let n = A.data.skills.filter((s) => s[A.groupKey] === island.name && A.visible(s)).length, b = document.createElement("button");
        b.type = "button", b.className = "skm-island", b.style.opacity = n ? 1 : 0.35, b.append(island.name, Object.assign(document.createElement("span"), { textContent: String(n) })), b.addEventListener("click", () => hooks.onIsland(island.name)), names.append(b);
      }
  }
  function placeNames() {
    A.view.id === "hex" && hex_default.islands.forEach((island, i) => {
      let el = names.children[i];
      if (!el) return;
      let [x, y] = hex_default.screen(island.x, island.y);
      el.style.transform = "translate(".concat(x, "px, ").concat(y, "px) translate(-50%, -50%)");
    });
  }
  function placePeek() {
    let v = A.hover;
    if (!v || v.toggle || v.quiet || A.picked.length === 1 && A.picked[0] === v.id || flight) return peek.classList.remove("is-on");
    let p3 = v.id && A.view.at(v.id), [x, y, r] = p3 || [...mouse, 8], w = peek.offsetWidth, h7 = peek.offsetHeight, gap = r + 8, left = Math.max(12, Math.min(W() - w - 12, x - w / 2)), top = y - gap - h7 > A.inset.t ? y - gap - h7 : Math.min(H() - h7 - 12, y + gap);
    peek.style.transform = "translate(".concat(left, "px, ").concat(top, "px)"), peek.classList.add("is-on");
  }
  let same = (a, b) => a === b || a && b && a.id === b.id && a.toggle === b.toggle && a.title === b.title;
  function setHover(v) {
    if (!same(v, A.hover)) {
      if (A.hover = v, cv.classList.toggle("is-over", !!v), v?.id) {
        let s = A.byId.get(v.id);
        peek.replaceChildren(Object.assign(document.createElement("b"), { textContent: s.name }), Object.assign(document.createElement("p"), { textContent: summary(s) }));
      } else v?.ids && peek.replaceChildren(Object.assign(document.createElement("b"), { textContent: "".concat(v.title, "\uFF0C").concat(v.ids.length, " \u4E2A") }), Object.assign(document.createElement("p"), { textContent: v.ids.slice(0, 9).join("\u3001") + (v.ids.length > 9 ? " \u7B49" : "") }));
      wake();
    }
  }
  let point = (e) => {
    let r = box2.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  function down(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    cv.setPointerCapture(e.pointerId), touches.set(e.pointerId, point(e));
    let [x, y] = point(e);
    drag = { x, y, moved: touches.size > 1 };
  }
  function move(e) {
    let prev = touches.get(e.pointerId), at2 = point(e);
    if (mouse = at2, !!A.view) {
      if (!prev) {
        over = !0, setHover(A.view.hit(...at2)), A.hover && placePeek();
        return;
      }
      if (touches.size === 2) {
        let other = [...touches].find(([id]) => id !== e.pointerId)[1];
        A.view.zoom(Math.hypot(at2[0] - other[0], at2[1] - other[1]) / Math.max(1, Math.hypot(prev[0] - other[0], prev[1] - other[1])), (at2[0] + other[0]) / 2, (at2[1] + other[1]) / 2), wake();
      } else
        !drag.moved && Math.hypot(at2[0] - drag.x, at2[1] - drag.y) > 4 && (drag.moved = !0, cv.classList.add("is-dragging"), setHover(null)), drag.moved && (A.view.pan(at2[0] - prev[0], at2[1] - prev[1]), wake());
      touches.set(e.pointerId, at2);
    }
  }
  function release(e) {
    if (!touches.delete(e.pointerId)) return;
    if (cv.classList.remove("is-dragging"), drag.moved) {
      A.view.release?.(), wake();
      return;
    }
    if (e.type !== "pointerup") return;
    let v = A.view.hit(...point(e)), more = e.metaKey || e.ctrlKey || e.shiftKey;
    v ? v.toggle ? (A.view.toggle(v.toggle), wake()) : v.ids ? hooks.onSelect(more ? [.../* @__PURE__ */ new Set([...A.picked, ...v.ids])] : v.ids, { focus: !1 }) : more ? hooks.onSelect(A.picked.includes(v.id) ? A.picked.filter((p3) => p3 !== v.id) : [...A.picked, v.id], { focus: !1 }) : (setHover(null), hooks.onSelect([v.id], { focus: !0 })) : more || hooks.onSelect([], { focus: !1 });
  }
  let leave = () => {
    over = !1, touches.size || setHover(null);
  };
  function wheel(e) {
    e.preventDefault(), A.view && (e.ctrlKey || e.metaKey ? A.view.zoom(Math.exp(-e.deltaY * 9e-3), ...point(e)) : A.view.wheel(e.deltaX, e.deltaY), wake());
  }
  cv.addEventListener("pointerdown", down), cv.addEventListener("pointermove", move), cv.addEventListener("pointerup", release), cv.addEventListener("pointercancel", release), cv.addEventListener("pointerleave", leave);
  for (let el of [cv, names]) el.addEventListener("wheel", wheel, { passive: !1 });
  let resized = new ResizeObserver(() => {
    let before = A.box;
    size4(), A.data && A.view && (before.w !== A.box.w || before.h !== A.box.h) && (A.view.build("data"), renderNames()), wake();
  });
  resized.observe(box2);
  let watch = Object.assign(document.createElement("span"), { className: "skm-probe skm-probe-watch" });
  watch.setAttribute("aria-hidden", "true"), probe.after(watch);
  let themed = () => {
    colors(), wake();
  };
  return watch.addEventListener("transitionend", themed), colors(), size4(), {
    setData(next) {
      let first = !A.data;
      A.data = next, A.byId = new Map(next.skills.map((s) => [s.id, s])), clearTones();
      for (let s of next.skills) A.st.has(s.id) || A.st.set(s.id, { lit: 0, dim: 1, lift: 0 });
      for (let id of A.st.keys()) A.byId.has(id) || A.st.delete(id);
      A.view && (A.view.build(first ? void 0 : "data"), first && A.view.fit(!0)), renderNames(), wake();
    },
    setVisible(test) {
      A.visible = test, A.view && !A.view.keeps && A.view.build("filter"), renderNames(), wake();
    },
    setGroup(key) {
      A.groupKey !== key && (A.groupKey = key, clearTones(), A.themed = !0, A.data && A.view && (A.view.build("group"), A.view.fit()), renderNames(), wake());
    },
    setPicked(ids) {
      A.picked = ids, wake();
    },
    setInsets(inset) {
      A.inset = inset, wake();
    },
    show(id) {
      let next = VIEWS.find((v) => v.id === id) || hex_default;
      if (next === A.view || !A.data) {
        A.view ||= next;
        return;
      }
      let from = A.view && !calm ? A.data.skills.filter(A.visible).map((s) => [s, A.view.at(s.id)]).filter((x) => x[1]) : [];
      A.view = next, setHover(null), next.build(calm || from.length ? void 0 : "enter"), next.fit(!0), renderNames(), A.picked.length === 1 && next.focus(A.picked[0]), from.length && (flight = {
        t: performance.now(),
        dots: from.map(([s, p3]) => {
          let t = tone(s[A.groupKey]);
          return { id: s.id, from: [p3[0], p3[1]], lag: Math.random() * 0.15, r: installed(s) ? 4 : 2.6, a: installed(s) ? 0.95 : 0.7, color: installed(s) ? t.lit : t.edge };
        })
      }), wake();
    },
    zoom(f) {
      A.view?.zoom(f), wake();
    },
    fit() {
      A.view?.fit(), wake();
    },
    focus(id) {
      A.view?.focus(id), wake();
    },
    dispose() {
      disposed = !0, cancelAnimationFrame(raf), resized.disconnect(), watch.removeEventListener("transitionend", themed), watch.remove(), cv.removeEventListener("pointerdown", down), cv.removeEventListener("pointermove", move), cv.removeEventListener("pointerup", release), cv.removeEventListener("pointercancel", release), cv.removeEventListener("pointerleave", leave);
      for (let el of [cv, names]) el.removeEventListener("wheel", wheel);
      reset();
    }
  };
}

// vora/packages/dsh-skill-map/dsh/ui/install.js
var React42 = __toESM(require("react"), 1);

// vora/packages/dsh-skill-map/dsh/ui/model.js
var CHANNEL = "/dsh-skill-map", SkillMapRequestError = class extends Error {
  constructor(message, code) {
    super(message), this.name = "SkillMapRequestError", this.code = code;
  }
};
function createCall(rpc) {
  return async function(endpoint, payload = {}, signal) {
    let result = await rpc.call(CHANNEL, endpoint, payload ?? {}, signal);
    if (result?.ok === !0) return result.value;
    throw result?.ok === !1 ? new SkillMapRequestError(result.error?.message || "\u6CA1\u6709\u5B8C\u6210\uFF0C\u518D\u8BD5\u4E00\u6B21", result.error?.code) : new SkillMapRequestError("\u6280\u80FD\u5730\u56FE\u6CA1\u6709\u56DE\u5E94\uFF0C\u518D\u8BD5\u4E00\u6B21", "invalid-response");
  };
}
var installed3 = (s) => s.agents.length > 0, orphan = (s) => installed3(s) && !s.source && !s.copies.some((c) => c.git?.tracked), lacks = (s) => s.copies.some((c) => c.update?.missing);
function prepare(data) {
  for (let s of data.skills) s.orphan = orphan(s);
  return data;
}
var STATES = [
  { id: "installed", label: "\u5DF2\u5B89\u88C5", test: installed3 },
  { id: "idle", label: "\u53EA\u5728\u9879\u76EE\u91CC", test: (s) => !installed3(s) },
  { id: "vora", label: "Vora Agent \u80FD\u7528", test: (s) => s.vora },
  { id: "differ", label: "\u5185\u5BB9\u4E0D\u4E00\u81F4", test: (s) => s.variants > 1 },
  { id: "orphan", label: "\u6765\u6E90\u4E0D\u660E", test: (s) => s.orphan },
  { id: "blank", label: "\u8FD8\u6CA1\u5907\u6CE8", test: (s) => !s.note },
  { id: "behind", label: "\u6709\u66F4\u65B0", test: (s) => s.update === "behind" },
  { id: "gone", label: "\u4E0A\u6E38\u5DF2\u79FB\u9664", test: (s) => s.update === "gone" },
  { id: "lack", label: "\u7F3A\u6587\u4EF6", test: lacks }
];
function states(data) {
  return STATES.filter(({ id }) => ["behind", "gone", "lack"].includes(id) && !data.checkedAt ? !1 : id === "lack" ? data.skills.some(lacks) : !0);
}
var otherKey = (groupKey) => groupKey === "purpose" ? "owner" : "purpose", TESTS = {
  state: (s, v) => STATES.find((x) => x.id === v).test(s),
  agent: (s, v) => s.agents.includes(v),
  facet: (s, v, groupKey) => s[otherKey(groupKey)] === v
};
function passes(s, { filter, query, groupKey }, skip) {
  return Object.keys(TESTS).every((k) => k === skip || !filter[k] || TESTS[k](s, filter[k], groupKey)) ? !query || [s.name, s.note, s.description, s.purpose, s.owner, ...s.tags, ...s.projects].join(" ").toLowerCase().includes(query) : !1;
}
var count3 = (data, view, kind, value) => data.skills.filter((s) => passes(s, view, kind) && TESTS[kind](s, value, view.groupKey)).length, summary2 = (s) => s.note || s.description || "\u8FD8\u6CA1\u6709\u8BF4\u660E";
function searchHits(data, view) {
  let q = view.query;
  if (!q) return [];
  let rank = (s) => {
    let n = s.name.toLowerCase();
    return n.startsWith(q) ? 0 : n.includes("-" + q) ? 1 : n.includes(q) ? 2 : s.note.toLowerCase().includes(q) ? 3 : 4;
  };
  return data.skills.filter((s) => passes(s, view)).sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length).slice(0, 30);
}
var PREFS = "dsh-skill-map:prefs";
function readPrefs() {
  try {
    let value = JSON.parse(window.localStorage.getItem(PREFS) ?? "null");
    return {
      view: value?.view === "mind" ? "mind" : "hex",
      groupKey: value?.groupKey === "owner" ? "owner" : "purpose",
      agents: Array.isArray(value?.agents) ? value.agents.filter((a) => typeof a == "string") : ["claude", "vora"]
    };
  } catch {
    return { view: "hex", groupKey: "purpose", agents: ["claude", "vora"] };
  }
}
function storePrefs(prefs) {
  try {
    window.localStorage.setItem(PREFS, JSON.stringify(prefs));
  } catch {
  }
}
var called = (names) => names.length > 1 ? "".concat(names.length, " \u4E2A\u6280\u80FD") : names[0];

// vora/packages/dsh-skill-map/dsh/ui/install.js
var h3 = React42.createElement, { useEffect: useEffect22, useRef: useRef21, useState: useState20 } = React42, when = (t) => {
  let d = new Date(t), today = d.toDateString() === (/* @__PURE__ */ new Date()).toDateString();
  return d.toLocaleString("zh-CN", today ? { hour: "2-digit", minute: "2-digit" } : { month: "long", day: "numeric" });
};
function InstallDialog({ open, onOpenChange, data, call, agents, onAgents, onDone }) {
  let container = usePortalContainer(), [source, setSource] = useState20(""), [got, setGot] = useState20(null), [chosen, setChosen] = useState20(() => /* @__PURE__ */ new Set()), [busy, setBusy] = useState20(""), [error, setError] = useState20(""), [bin, setBin] = useState20([]), [progress, setProgress] = useState20(null), input = useRef21(null), has = (name) => data.skills.some((s) => s.name === name && installed3(s));
  useEffect22(() => {
    if (!open) return;
    setSource(""), setGot(null), setChosen(/* @__PURE__ */ new Set()), setError(""), setBusy("");
    let controller = new AbortController();
    return call("trash/list", void 0, controller.signal).then(setBin, (e) => {
      controller.signal.aborted || setError(e.message);
    }), () => controller.abort();
  }, [open]), useEffect22(() => {
    if (busy !== "install") {
      setProgress(null);
      return;
    }
    let timer = setInterval(() => {
      call("progress/get").then(setProgress, () => {
      });
    }, 500);
    return () => clearInterval(timer);
  }, [busy]);
  async function run(kind, work) {
    if (!busy) {
      setBusy(kind), setError("");
      try {
        await work();
      } catch (e) {
        setError(e.message);
      } finally {
        setBusy("");
      }
    }
  }
  function probe(event) {
    event.preventDefault();
    let asked = source.trim();
    if (!asked) return input.current?.focus();
    setGot(null), run("probe", async () => {
      let r = await call("source/probe", { source: asked });
      setGot(r);
      let free2 = r.found.filter((f) => !has(f.name));
      setChosen(new Set(free2.length === 1 || /--skill|\s-s\s|@/.test(asked) ? free2.map((f) => f.name) : []));
    });
  }
  let free = got?.found.filter((f) => !has(f.name)) ?? [], targets = data.agents.filter((a) => a.id !== "agents" && a.here), toggle = (set, value) => {
    let next = new Set(set);
    return next.has(value) ? next.delete(value) : next.add(value), next;
  };
  function install() {
    run("install", async () => {
      let names = [...chosen], result = await call("skills/install", { id: got.id, names, agents: targets.filter((a) => agents.includes(a.id)).map((a) => a.id) });
      onOpenChange(!1), onDone(result.map, names, "\u5DF2\u5B89\u88C5 ".concat(called(names)));
    });
  }
  function restore(item) {
    run("restore", async () => {
      let result = await call("trash/restore", { id: item.id });
      setBin(await call("trash/list")), onDone(result.map, [], "\u5DF2\u6062\u590D ".concat(item.title));
    });
  }
  return h3(
    dist_exports.Root,
    { open, onOpenChange: (next) => {
      (!busy || next) && onOpenChange(next);
    } },
    h3(
      dist_exports.Portal,
      { container },
      h3(dist_exports.Overlay, { className: "skm-overlay" }),
      h3(
        dist_exports.Content,
        {
          className: "skm-dialog skm-install",
          "aria-describedby": void 0,
          onPointerDownOutside: (e) => e.preventDefault(),
          onInteractOutside: (e) => e.preventDefault(),
          onOpenAutoFocus: (e) => {
            e.preventDefault(), input.current?.focus();
          }
        },
        h3(
          "div",
          { className: "skm-dialog-head" },
          h3(dist_exports.Title, { className: "skm-dialog-title" }, "\u5B89\u88C5\u6280\u80FD"),
          h3(dist_exports.Close, { asChild: !0 }, h3(IconButton, { label: "\u5173\u95ED", keys: "Esc", size: "sm" }, h3(CloseIcon)))
        ),
        h3(
          "form",
          { className: "skm-source", onSubmit: probe },
          h3("input", {
            ref: input,
            className: "skm-input",
            type: "text",
            autoComplete: "off",
            spellCheck: !1,
            maxLength: 2e3,
            value: source,
            "aria-label": "\u6765\u6E90",
            placeholder: "owner/repo\u3001\u94FE\u63A5\uFF0C\u6216\u6574\u6761 npx skills add \u547D\u4EE4",
            onChange: (e) => {
              setSource(e.target.value), (got || error) && (setGot(null), setError(""), setChosen(/* @__PURE__ */ new Set()));
            }
          }),
          h3(Button, { type: "submit", variant: "secondary", busy: busy === "probe", disabled: !!busy && busy !== "probe" }, "\u67E5\u627E")
        ),
        error ? h3("p", { className: "skm-bad", role: "alert" }, error) : null,
        got ? h3(
          React42.Fragment,
          null,
          h3(
            "div",
            { className: "skm-found-head" },
            h3("span", null, "".concat(got.from, " \u91CC\u6709 ").concat(got.found.length, " \u4E2A\u6280\u80FD")),
            free.length > 1 ? h3(Button, { variant: "quiet", size: "sm", onClick: () => setChosen(new Set(chosen.size === free.length ? [] : free.map((f) => f.name))) }, chosen.size === free.length ? "\u5168\u4E0D\u9009" : "\u5168\u9009") : null
          ),
          h3("div", { className: "skm-found", role: "group", "aria-label": "\u8981\u5B89\u88C5\u7684\u6280\u80FD" }, got.found.map((f) => {
            let done = has(f.name), on = chosen.has(f.name);
            return h3(
              "button",
              {
                key: f.name,
                type: "button",
                className: "skm-found-item",
                "aria-pressed": on,
                disabled: done || !!busy,
                onClick: () => setChosen(toggle(chosen, f.name))
              },
              h3("i", { className: "skm-found-check" }, on ? h3(CheckIcon) : null),
              h3("b", null, f.name),
              h3("em", null, done ? "\u5DF2\u5B89\u88C5" : "".concat(f.files, " \u4E2A\u6587\u4EF6").concat(f.scripts ? "\uFF0C\u542B ".concat(f.scripts, " \u4E2A\u811A\u672C") : "")),
              h3("small", null, f.description || "\u6CA1\u6709\u8BF4\u660E")
            );
          })),
          h3(
            "div",
            { className: "skm-install-foot" },
            h3("div", { className: "skm-chips", role: "group", "aria-label": "\u88C5\u5230" }, targets.map((a) => h3(Chip, {
              key: a.id,
              pressed: agents.includes(a.id),
              disabled: !!busy,
              onClick: () => onAgents(agents.includes(a.id) ? agents.filter((x) => x !== a.id) : [...agents, a.id])
            }, a.name))),
            // With several files the label counts them instead of spinning; the run guard ignores repeated clicks.
            h3(
              Button,
              { variant: "primary", busy: busy === "install" && !(progress?.total > 1), disabled: !chosen.size || !!busy && busy !== "install", onClick: install },
              busy === "install" && progress?.total > 1 ? "\u6B63\u5728\u4E0B\u8F7D ".concat(progress.done, " / ").concat(progress.total) : "\u5B89\u88C5".concat(chosen.size > 1 ? " ".concat(chosen.size, " \u4E2A") : "")
            )
          ),
          h3("p", { className: "skm-hint" }, "\u6587\u4EF6\u653E\u5728\u901A\u7528\u76EE\u5F55\uFF0C\u9009\u4E2D\u7684 Agent \u5404\u5EFA\u4E00\u4E2A\u94FE\u63A5")
        ) : bin.length ? h3(
          React42.Fragment,
          null,
          h3("h3", { className: "skm-section-title" }, "\u6700\u8FD1\u79FB\u9664"),
          h3("div", { className: "skm-bin" }, bin.map((item) => h3(
            "div",
            { key: item.id, className: "skm-bin-row" },
            h3("b", null, item.title),
            h3("small", null, when(item.at)),
            h3(Button, { variant: "quiet", size: "sm", disabled: !!busy, onClick: () => restore(item) }, "\u6062\u590D")
          )))
        ) : null
      )
    )
  );
}

// vora/packages/dsh-skill-map/dsh/ui/panel.js
var React43 = __toESM(require("react"), 1);
var h4 = React43.createElement, { useEffect: useEffect23, useRef: useRef22, useState: useState21 } = React43, ours = (c) => (c.update?.kind === "cli" || c.update?.kind === "site") && c.update.state === "behind", upgradable = (list) => list.filter((s) => s.copies.some(ours)).map((s) => ({ s, risky: s.copies.some((c) => ours(c) && c.update.edited !== !1) })), shellQuote = (p3) => /^[A-Za-z]:[\\/]|\\/.test(p3) ? /[\s"'`$&|;<>()]/.test(p3) ? '"'.concat(p3.replaceAll('"', '\\"'), '"') : p3 : p3.replace(/[^\p{L}\p{N}_./~@:-]/gu, "\\$&"), date = (t) => new Date(t).toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
function CopyButton({ text, label }) {
  let [done, setDone] = useState21(!1), [failed, setFailed] = useState21(!1);
  return useEffect23(() => {
    if (!done) return;
    let t = setTimeout(() => setDone(!1), 1200);
    return () => clearTimeout(t);
  }, [done]), h4(IconButton, {
    label: failed ? "\u6CA1\u80FD\u5199\u5165\u526A\u8D34\u677F\uFF0C\u8BF7\u624B\u52A8\u9009\u4E2D\u590D\u5236" : label,
    size: "xs",
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(text), setDone(!0), setFailed(!1);
      } catch {
        setFailed(!0);
      }
    }
  }, h4(done ? CheckIcon : CopyIcon));
}
function Command({ text }) {
  return h4("div", { className: "skm-command" }, h4("code", null, text), h4(CopyButton, { text, label: "\u590D\u5236\u547D\u4EE4" }));
}
function UpdateText({ copy, onUpgrade, busy }) {
  let u = copy.update, changes = [["changed", "\u6539\u4E86"], ["added", u.missing ? "\u591A\u51FA" : "\u65B0\u589E"], ["removed", "\u5220\u4E86"]].filter(([k]) => u[k]).map(([k, t]) => "".concat(t, " ").concat(u[k], " \u4E2A\u6587\u4EF6")).join("\u3001"), bad = (text) => h4("p", { className: "skm-bad" }, text);
  if (u.state === "failed") return bad("\u8FD9\u6B21\u6CA1\u67E5\u5230\uFF1A".concat(u.why));
  if (u.state === "gone") return h4("p", null, "\u4E0A\u6E38\u5DF2\u7ECF\u6CA1\u6709\u5B83\u4E86\uFF0C\u53EF\u80FD\u6539\u540D\u3001\u5408\u5E76\u6216\u4E0B\u67B6\u3002\u672C\u673A\u8FD9\u4EFD\u8FD8\u80FD\u7528\uFF0C\u4F46\u4E0D\u4F1A\u518D\u6709\u66F4\u65B0");
  if (u.state === "ahead") return h4("p", null, "\u4E0A\u6E38\u6CA1\u6709\u53D8\uFF0C\u672C\u673A\u6709\u6539\u52A8\u8FD8\u6CA1\u63A8\u9001");
  if (u.state === "current") return h4("p", null, "\u5DF2\u662F\u6700\u65B0".concat(u.edited ? "\uFF0C\u672C\u673A\u6709\u6539\u52A8\u8FD8\u6CA1\u63D0\u4EA4" : ""));
  if (ours(copy))
    return h4(
      React43.Fragment,
      null,
      u.missing ? bad("\u7F3A ".concat(u.missing, " \u4E2A\u6587\u4EF6\uFF1A\u6B63\u6587\u91CC\u5F15\u7528\u4E86\uFF0C\u672C\u673A\u5374\u6CA1\u6709\uFF0C\u591A\u534A\u662F\u5F53\u521D\u6CA1\u88C5\u5168\uFF0C\u7528\u5230\u65F6\u4F1A\u51FA\u9519")) : null,
      h4("p", null, "\u4E0A\u6E38".concat(changes)),
      u.edited !== !1 ? bad("\u672C\u673A\u5185\u5BB9\u548C\u5B89\u88C5\u65F6\u4E0D\u4E00\u6837\uFF0C\u53EF\u80FD\u6539\u8FC7\uFF0C\u4E5F\u53EF\u80FD\u7528\u522B\u7684\u65B9\u5F0F\u66F4\u65B0\u8FC7\u3002\u66F4\u65B0\u540E\u65E7\u7248\u5728\u300C\u6700\u8FD1\u79FB\u9664\u300D\u91CC\uFF0C\u80FD\u6062\u590D") : null,
      h4(Button, { variant: "primary", size: "sm", busy, onClick: onUpgrade }, "\u66F4\u65B0")
    );
  let repo = /^[\w.-]+\/[\w.-]+$/.test(copy.git?.remote || "") && u.kind === "repo" ? copy.git.remote : "", link = repo && u.branch && u.state === "behind" ? "https://github.com/".concat(repo, "/commits/").concat(u.branch, "/").concat(copy.path.slice(u.top.length + 1).split(/[\\/]/).map(encodeURIComponent).join("/")) : "";
  return h4(
    React43.Fragment,
    null,
    h4("p", null, "\u4E0A\u6E38".concat(changes)),
    u.pull ? h4(React43.Fragment, null, h4("p", null, "\u66F4\u65B0\u4F1A\u62C9\u53D6\u6574\u4E2A\u4ED3\u5E93"), h4(Command, { text: "git -C ".concat(shellQuote(u.top), " pull --ff-only") })) : h4("p", null, "\u4ED3\u5E93 ".concat(u.top, " ").concat(u.edited ? "\u91CC\u8FD9\u4E2A\u6280\u80FD\u672C\u673A\u4E5F\u6539\u8FC7" : "\u6709\u522B\u7684\u6539\u52A8\uFF0C\u6216\u4E0D\u5728\u4E3B\u5206\u652F\u4E0A", "\uFF0C\u9700\u8981\u81EA\u5DF1\u5408\u5E76")),
    link ? h4("p", null, h4("a", { className: "skm-link", href: link, target: "_blank", rel: "noreferrer" }, "\u770B\u4E0A\u6E38\u7684\u63D0\u4EA4")) : null
  );
}
function Updates({ data, skill, place, onUpgrade, busy }) {
  if (!data.checkedAt) return null;
  let list = skill.copies.filter((c) => c.update), when2 = new Date(data.checkedAt).toLocaleString("zh-CN", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return list.length ? h4(Section, { title: "\u66F4\u65B0\uFF0C".concat(when2, "\u68C0\u67E5") }, list.map((c) => h4(
    "div",
    { key: c.path, className: "skm-update" },
    skill.copies.length > 1 ? h4("b", null, place(c)) : null,
    h4(UpdateText, { copy: c, onUpgrade, busy })
  ))) : h4(Section, { title: "\u66F4\u65B0" }, h4("div", { className: "skm-update" }, h4("p", null, skill.orphan || !skill.copies.some((c) => c.git?.remote) ? "\u6CA1\u6709\u6765\u6E90\u8BB0\u5F55\uFF0C\u67E5\u4E0D\u4E86\u66F4\u65B0" : "\u4E0A\u6B21\u68C0\u67E5\u540E\u672C\u673A\u6709\u53D8\u5316\uFF0C\u518D\u68C0\u67E5\u4E00\u6B21\u624D\u77E5\u9053")));
}
function Section({ title, children }) {
  return h4("section", { className: "skm-section" }, h4("h3", { className: "skm-section-title" }, title), children);
}
function Relations({ data, skill, onGo }) {
  let all = data.skills, byId = new Map(all.map((s) => [s.id, s])), near = (a) => a.id !== skill.parent && a.parent !== skill.id;
  return [
    ["\u5C5E\u4E8E", all.filter((a) => a.id === skill.parent)],
    ["\u4E0B\u9762\u6709", all.filter((a) => a.parent === skill.id)],
    ["\u5B83\u63D0\u5230", skill.refs.map((id) => byId.get(id)).filter((a) => a && near(a))],
    ["\u63D0\u5230\u5B83", all.filter((a) => a.refs.includes(skill.id) && near(a))]
  ].filter(([, list]) => list.length).map(([title, list]) => h4(Section, { key: title, title }, h4(
    "div",
    { className: "skm-chips" },
    list.map((a) => h4(Chip, { key: a.id, pressed: void 0, onClick: () => onGo(a.id) }, a.name))
  )));
}
function Note({ skill, onSave }) {
  let [draft, setDraft] = useState21(skill.note), timer = useRef22(0), saved = useRef22(skill.note);
  useEffect23(() => {
    setDraft(skill.note), saved.current = skill.note;
  }, [skill.id, skill.note]);
  let save = (value) => {
    clearTimeout(timer.current);
    let note = value.trim();
    note !== saved.current && (saved.current = note, onSave(note));
  };
  return useEffect23(() => () => clearTimeout(timer.current), []), h4("textarea", {
    className: "skm-textarea",
    rows: 2,
    maxLength: 500,
    value: draft,
    "aria-label": "\u8FD9\u662F\u5E72\u4EC0\u4E48\u7528\u7684",
    placeholder: "\u7528\u81EA\u5DF1\u7684\u8BDD\u5199\u4E00\u53E5",
    onChange: (e) => {
      let value = e.target.value;
      setDraft(value), clearTimeout(timer.current), timer.current = setTimeout(() => save(value), 600);
    },
    onBlur: () => save(draft),
    onKeyDown: (e) => {
      e.key === "Enter" && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing && e.currentTarget.blur();
    }
  });
}
function FullText({ skill, call }) {
  let [open, setOpen] = useState21(!1), [text, setText] = useState21(null), [error, setError] = useState21("");
  return useEffect23(() => {
    setOpen(!1), setText(null), setError("");
  }, [skill.id]), useEffect23(() => {
    if (!open || text !== null) return;
    let controller = new AbortController();
    return call("skills/text", { path: skill.copies[0].path }, controller.signal).then((value) => setText(value.text), (e) => {
      controller.signal.aborted || setError(e.message);
    }), () => controller.abort();
  }, [open, text, skill.id]), h4(
    React43.Fragment,
    null,
    h4("button", { type: "button", className: "skm-disclosure", "aria-expanded": open, onClick: () => setOpen(!open) }, "SKILL.md \u5168\u6587", h4(ChevronDownIcon, { className: "skm-chevron" })),
    open ? error ? h4("p", { className: "skm-bad" }, "\u6253\u4E0D\u5F00\u5168\u6587\uFF1A".concat(error)) : h4("pre", { className: "skm-text", "aria-busy": text === null || void 0 }, text ?? "") : null
  );
}
function Tags({ all, data, onMark }) {
  let [value, setValue] = useState21(""), tags = [...new Set(all.flatMap((a) => a.tags))], others = [...new Set(data.skills.flatMap((a) => a.tags))].filter((t) => !tags.includes(t)).slice(0, 8);
  return h4(
    "div",
    { className: "skm-chips" },
    tags.map((t) => h4("button", {
      key: t,
      type: "button",
      className: "skm-chip skm-tag",
      "aria-label": "\u53BB\u6389\u6807\u7B7E ".concat(t),
      onClick: () => {
        for (let a of all) a.tags.includes(t) && onMark({ tags: a.tags.filter((x) => x !== t) }, [a.id]);
      }
    }, t, h4(SmallCloseIcon))),
    others.map((t) => h4(Chip, { key: t, pressed: !1, onClick: () => onMark({ addTag: t }) }, t)),
    h4("input", {
      className: "skm-newtag",
      type: "text",
      maxLength: 20,
      placeholder: "\u65B0\u6807\u7B7E",
      "aria-label": "\u65B0\u6807\u7B7E\uFF0C\u6309\u56DE\u8F66\u6DFB\u52A0",
      value,
      onChange: (e) => setValue(e.target.value),
      onKeyDown: (e) => {
        e.key === "Enter" && !e.nativeEvent.isComposing && value.trim() && (onMark({ addTag: value }), setValue(""));
      }
    })
  );
}
function DetailPanel({ data, all, groupKey, sheet, busy, call, onClose, onSelect, onMark, onAct }) {
  let s = all[0], many = all.length > 1, agentName = (id) => data.agents.find((a) => a.id === id)?.name ?? id, place = (c) => [...new Set(c.places.map((p3) => p3.agent ? agentName(p3.agent) : "\u9879\u76EE ".concat(p3.project)))].join("\u3001"), newest = s.copies.reduce((a, b) => a.mtime > b.mtime ? a : b), same = (k) => all.every((a) => a[k] === s[k]) ? s[k] : "", up = upgradable(all), upgrade = () => onAct("skills/upgrade", { ids: up.map((x) => x.s.id) }, (r) => r.n > 1 ? "\u5DF2\u66F4\u65B0 ".concat(r.n, " \u4E2A\u6280\u80FD") : "\u5DF2\u66F4\u65B0", "\u6B63\u5728\u66F4\u65B0 ".concat(called(up.map((x) => x.s.name)))), kinds = (k) => h4("div", { className: "skm-chips" }, data[k + "s"].map((v) => {
    let t = tone(v, k);
    return h4(Chip, {
      key: v,
      pressed: same(k) === v,
      className: "skm-kind".concat(all.some((a) => !a.confirmed[k]) ? " is-guess" : ""),
      style: { "--skm-tone": t.lit, "--skm-tone-ink": t.ink },
      onClick: () => onMark({ [k]: v })
    }, v);
  })), installedList = all.filter(installed3);
  return h4(
    "aside",
    { className: "skm-detail", "data-sheet": sheet ? "true" : "false", "aria-label": many ? "\u5DF2\u9009 ".concat(all.length, " \u4E2A\u6280\u80FD") : "".concat(s.name, " \u7684\u8BE6\u60C5") },
    h4(
      "div",
      { className: "skm-detail-head" },
      h4("h2", { className: "skm-detail-title" }, many ? "\u5DF2\u9009 ".concat(all.length, " \u4E2A\u6280\u80FD") : s.name),
      h4(IconButton, { label: "\u5173\u95ED", keys: "Esc", size: "sm", onClick: onClose }, h4(CloseIcon))
    ),
    h4(
      "div",
      { className: "skm-detail-scroll" },
      many ? h4(
        React43.Fragment,
        null,
        h4("div", { className: "skm-chips" }, all.map((a) => h4(Chip, { key: a.id, pressed: void 0, className: installed3(a) ? "" : "is-off", onClick: () => onSelect([a.id], { focus: !0 }) }, a.name))),
        up.length ? h4(
          Section,
          { title: "".concat(up.length, " \u4E2A\u53EF\u4EE5\u5728\u8FD9\u91CC\u66F4\u65B0") },
          up.some((a) => a.risky) ? h4("p", { className: "skm-bad" }, "".concat(up.filter((a) => a.risky).map((a) => a.s.name).join("\u3001"), " \u7684\u672C\u673A\u5185\u5BB9\u548C\u5B89\u88C5\u65F6\u4E0D\u4E00\u6837\uFF0C\u66F4\u65B0\u540E\u65E7\u7248\u5728\u300C\u6700\u8FD1\u79FB\u9664\u300D\u91CC")) : null,
          h4("div", null, h4(Button, { variant: "primary", size: "sm", busy, onClick: upgrade }, "\u66F4\u65B0 ".concat(up.length, " \u4E2A")))
        ) : null
      ) : h4(
        React43.Fragment,
        null,
        h4(
          "div",
          { className: "skm-status" },
          s.variants > 1 ? h4("p", { className: "skm-bad" }, "".concat(s.copies.length, " \u4EFD\u526F\u672C\u91CC\u6709 ").concat(s.variants, " \u79CD\u5185\u5BB9\uFF0C\u6700\u8FD1\u6539\u8FC7\u7684\u662F ").concat(place(newest), " \u90A3\u4EFD")) : null,
          s.orphan ? h4("p", { className: "skm-bad" }, "\u67E5\u4E0D\u5230\u6765\u6E90\uFF0C\u4E5F\u6CA1\u6709\u63D0\u4EA4\u5230 git\uFF0C\u8BEF\u5220\u540E\u627E\u4E0D\u56DE\u6765") : s.source ? h4("p", null, "\u6765\u81EA ".concat(s.source)) : null,
          h4("p", null, s.vora ? "Vora Agent \u80FD\u7528\u5B83" : "Vora Agent \u7528\u4E0D\u5230\u5B83")
        ),
        h4(Section, { title: "\u8FD9\u662F\u5E72\u4EC0\u4E48\u7528\u7684" }, h4(Note, { skill: s, onSave: (note) => onMark({ note }, [s.id]) }))
      ),
      h4(Section, { title: "\u88C5\u5230" }, h4("div", { className: "skm-chips" }, data.agents.filter((a) => a.here).map((a) => {
        let n = all.filter((x) => x.agents.includes(a.id)).length, on = n === all.length;
        return h4(Chip, {
          key: a.id,
          pressed: on,
          disabled: busy,
          onClick: () => {
            let ids = all.filter((x) => x.agents.includes(a.id) === on).map((x) => x.id), names = all.filter((x) => ids.includes(x.id)).map((x) => x.name);
            onAct("skills/place", { ids, agent: a.id, on: !on }, () => on ? "\u5DF2\u628A ".concat(called(names), " \u4ECE ").concat(a.name, " \u79FB\u9664") : "\u5DF2\u628A ".concat(called(names), " \u88C5\u5230 ").concat(a.name));
          }
        }, a.name, many && n && n < all.length ? h4("span", { className: "skm-chip-count" }, n) : null);
      }))),
      h4(Section, { title: "\u7528\u9014" }, kinds("purpose")),
      h4(Section, { title: "\u5F52\u5C5E" }, kinds("owner")),
      h4(Section, { title: "\u6807\u7B7E" }, h4(Tags, { all, data, onMark })),
      many ? null : h4(
        React43.Fragment,
        null,
        h4(Updates, { data, skill: s, place, onUpgrade: upgrade, busy }),
        h4(Relations, { data, skill: s, onGo: (id) => onSelect([id], { focus: !0 }) }),
        h4(Section, { title: "\u5728\u54EA\u91CC" }, s.copies.map((c) => h4(
          "div",
          { key: c.path, className: "skm-copy" },
          h4(
            "div",
            { className: "skm-copy-text" },
            h4("b", null, place(c), s.variants > 1 && c === newest ? h4("em", null, "\u6700\u8FD1\u6539\u8FC7") : null),
            h4("p", { className: "skm-path" }, c.path),
            h4("p", null, "".concat(date(c.mtime), "\u4FEE\u6539\uFF0C").concat(c.files, " \u4E2A\u6587\u4EF6").concat(c.scripts ? "\uFF0C\u542B ".concat(c.scripts, " \u4E2A\u811A\u672C") : ""))
          ),
          h4(CopyButton, { text: c.path, label: "\u590D\u5236\u8DEF\u5F84" })
        ))),
        s.description ? h4(Section, { title: "\u539F\u59CB\u8BF4\u660E" }, h4("p", { className: "skm-desc" }, s.description)) : null,
        h4(FullText, { skill: s, call })
      ),
      installedList.length ? h4("div", { className: "skm-detail-foot" }, h4(Button, {
        variant: "danger",
        busy,
        onClick: () => {
          let left = installedList.some((a) => a.projects.length);
          onAct("skills/remove", { ids: installedList.map((a) => a.id) }, () => "\u5DF2\u5378\u8F7D ".concat(called(installedList.map((a) => a.name))).concat(left ? "\uFF0C\u9879\u76EE\u91CC\u7684\u6587\u4EF6\u8FD8\u5728" : ""));
        }
      }, many ? "\u5378\u8F7D ".concat(installedList.length, " \u4E2A") : "\u5378\u8F7D")) : null
    )
  );
}

// vora/packages/dsh-skill-map/dsh/ui/toast.js
var React44 = __toESM(require("react"), 1), h5 = React44.createElement, { useEffect: useEffect24, useMemo: useMemo10, useRef: useRef23, useState: useState22 } = React44;
function useToast() {
  let [message, setMessage] = useState22(null);
  return useMemo10(() => ({
    message,
    show: (text, { stay = !1, undo } = {}) => setMessage({ text, stay, undo, key: Date.now() + Math.random() }),
    hide: () => setMessage(null)
  }), [message]);
}
function Toast({ toast }) {
  let { message } = toast, [paused, setPaused] = useState22(!1), left = useRef23(0), started = useRef23(0), duration = message?.undo ? 9e3 : 4200;
  return useEffect24(() => {
    left.current = duration, setPaused(!1);
  }, [message?.key]), useEffect24(() => {
    if (!message || message.stay || paused) return;
    started.current = performance.now();
    let timer = setTimeout(toast.hide, left.current);
    return () => {
      clearTimeout(timer), left.current -= performance.now() - started.current;
    };
  }, [message?.key, paused]), message ? h5(
    "div",
    {
      className: "skm-toast",
      role: "status",
      "data-paused": paused ? "true" : void 0,
      onPointerEnter: () => setPaused(!0),
      onPointerLeave: () => setPaused(!1)
    },
    h5("span", { className: "skm-toast-text" }, message.text),
    message.undo ? h5("button", { type: "button", className: "skm-toast-action", onClick: () => {
      toast.hide(), message.undo();
    } }, "\u64A4\u9500") : null,
    message.stay ? null : h5("i", { key: message.key, className: "skm-toast-timer", style: { animationDuration: "".concat(duration, "ms") } })
  ) : null;
}

// vora/packages/dsh-skill-map/dsh/ui/app.js
var h6 = React45.createElement, { useEffect: useEffect25, useMemo: useMemo11, useRef: useRef24, useState: useState23 } = React45, VIEWS2 = [["hex", "\u8702\u5DE2"], ["mind", "\u601D\u7EF4\u5BFC\u56FE"]], GROUPS = [{ value: "purpose", label: "\u6309\u7528\u9014" }, { value: "owner", label: "\u6309\u5F52\u5C5E" }], SHEET_BELOW = 960, LEGEND_BELOW = 720, NO_FILTER = { state: "", agent: "", facet: "" };
function Legend({ data, view, onToggle }) {
  let row = (kind, id, label) => {
    let on = view.filter[kind] === id, n = count3(data, view, kind, id);
    return h6(
      "button",
      { key: kind + id, type: "button", className: "skm-legend-row", "aria-pressed": on, "data-empty": n ? void 0 : "true", onClick: () => onToggle(kind, id) },
      h6("span", { className: "skm-legend-label" }, label),
      h6("span", { className: "skm-legend-count" }, n)
    );
  }, k = otherKey(view.groupKey);
  return h6(
    "div",
    { className: "skm-legend-groups" },
    h6("div", { className: "skm-legend-group", role: "group", "aria-label": "\u72B6\u6001" }, states(data).map((s) => row("state", s.id, s.label))),
    h6("div", { className: "skm-legend-group", role: "group", "aria-label": k === "owner" ? "\u5F52\u5C5E" : "\u7528\u9014" }, data[k + "s"].filter((v) => data.skills.some((s) => s[k] === v)).map((v) => row("facet", v, v))),
    h6("div", { className: "skm-legend-group", role: "group", "aria-label": "\u88C5\u5728" }, data.agents.filter((a) => data.skills.some((s) => s.agents.includes(a.id))).map((a) => row("agent", a.id, a.name)))
  );
}
function Search({ data, view, query, setQuery, onPick, inputRef }) {
  let container = React45.useContext(PortalContainer), [open, setOpen] = useState23(!1), list = useRef24(null), hits = searchHits(data, view), pick = (id) => {
    setOpen(!1), setQuery(""), inputRef.current?.blur(), onPick(id);
  };
  return h6(
    dist_exports3.Root,
    { open: open && !!view.query, onOpenChange: setOpen },
    h6(dist_exports3.Anchor, { asChild: !0 }, h6(
      "div",
      { className: "skm-search" },
      h6(SearchIcon, { className: "skm-search-icon" }),
      h6("input", {
        ref: inputRef,
        className: "skm-search-input",
        type: "search",
        autoComplete: "off",
        spellCheck: !1,
        value: query,
        placeholder: "\u641C\u540D\u5B57\u3001\u5907\u6CE8\u6216\u6807\u7B7E",
        "aria-label": "\u641C\u7D22\u6280\u80FD",
        onChange: (e) => {
          setQuery(e.target.value), setOpen(!0);
        },
        onFocus: () => setOpen(!0),
        onKeyDown: (e) => {
          e.nativeEvent.isComposing || (e.key === "ArrowDown" && (e.preventDefault(), list.current?.querySelector("button")?.focus()), e.key === "Enter" && hits[0] && (e.preventDefault(), pick(hits[0].id)), e.key === "Escape" && (open || query) && (e.preventDefault(), open && view.query ? setOpen(!1) : (setQuery(""), e.currentTarget.blur())));
        }
      }),
      h6("kbd", { className: "skm-kbd skm-search-key", "aria-hidden": !0 }, "/")
    )),
    h6(
      dist_exports3.Portal,
      { container },
      h6(
        dist_exports3.Content,
        {
          ref: list,
          className: "skm-menu skm-hits",
          align: "start",
          sideOffset: 6,
          collisionPadding: 12,
          "aria-label": "\u641C\u7D22\u7ED3\u679C",
          onOpenAutoFocus: (e) => e.preventDefault(),
          onCloseAutoFocus: (e) => e.preventDefault(),
          onInteractOutside: (e) => {
            inputRef.current?.contains(e.target) && e.preventDefault();
          },
          onKeyDown: (e) => {
            let items = [...list.current.querySelectorAll("button")], at2 = items.indexOf(document.activeElement);
            e.key === "ArrowDown" && (e.preventDefault(), items[Math.min(items.length - 1, at2 + 1)]?.focus()), e.key === "ArrowUp" && (e.preventDefault(), at2 <= 0 ? inputRef.current?.focus() : items[at2 - 1].focus());
          }
        },
        hits.length ? hits.map((s) => h6("button", { key: s.id, type: "button", className: "skm-menu-item skm-hit", onClick: () => pick(s.id) }, h6("b", null, s.name), h6("small", null, summary2(s)))) : h6("p", { className: "skm-hits-empty" }, "\u6CA1\u6709\u627E\u5230\u300C".concat(query.trim(), "\u300D").concat(Object.values(view.filter).some(Boolean) ? "\uFF0C\u8FD8\u5F00\u7740\u7B5B\u9009" : ""))
      )
    )
  );
}
function createSkillMapApp({ call }) {
  return function() {
    let [root, setRoot] = useState23(null), [width2, setWidth] = useState23(0), [data, setData] = useState23(null), [loadError, setLoadError] = useState23(null), [prefs, setPrefsState] = useState23(readPrefs), [filter, setFilter] = useState23(NO_FILTER), [query, setQuery] = useState23(""), [picked, setPicked] = useState23([]), [acting, setActing] = useState23(!1), [scanning, setScanning] = useState23(!1), [checking, setChecking] = useState23(null), [installing, setInstalling] = useState23(!1), [legendOpen, setLegendOpen] = useState23(!1), toast = useToast(), stageRef = useRef24(null), els = { box: useRef24(null), map: useRef24(null), fly: useRef24(null), names: useRef24(null), peek: useRef24(null), probe: useRef24(null) }, searchRef = useRef24(null), view = useMemo11(() => ({ filter, query: query.trim().toLowerCase(), groupKey: prefs.groupKey }), [filter, query, prefs.groupKey]), sheet = width2 > 0 && width2 < SHEET_BELOW, legendFloats = width2 > 0 && width2 < LEGEND_BELOW, byId = useMemo11(() => new Map((data?.skills ?? []).map((s) => [s.id, s])), [data]), selected = picked.map((id) => byId.get(id)).filter(Boolean);
    function setPrefs(patch) {
      setPrefsState((current) => {
        let next = { ...current, ...patch };
        return storePrefs(next), next;
      });
    }
    useEffect25(() => {
      if (root === null) return;
      let observer = new ResizeObserver(() => setWidth(root.getBoundingClientRect().width));
      return observer.observe(root), () => observer.disconnect();
    }, [root]);
    function accept(next) {
      let value = prepare(next);
      return setData(value), setPicked((ids) => ids.filter((id) => value.skills.some((s) => s.id === id))), value;
    }
    useEffect25(() => {
      let controller = new AbortController();
      return call("map/get", void 0, controller.signal).then(accept, (e) => {
        controller.signal.aborted || setLoadError(e.message);
      }), () => controller.abort();
    }, []), useEffect25(() => {
      let stage = mountStage(Object.fromEntries(Object.entries(els).map(([k, ref]) => [k, ref.current])), {
        onSelect: (ids, { focus: focus2 }) => select(ids, focus2),
        onIsland: (name) => select(stageData.current.skills.filter((s) => s[stageView.current.groupKey] === name && passes(s, stageView.current)).map((s) => s.id), !1)
      });
      return stageRef.current = stage, () => {
        stage.dispose(), stageRef.current = null;
      };
    }, []);
    let stageData = useRef24(null), stageView = useRef24(view);
    stageView.current = view, stageData.current = data, useEffect25(() => {
      stageRef.current?.setGroup(prefs.groupKey);
    }, [prefs.groupKey]), useEffect25(() => {
      stageRef.current?.setVisible((s) => passes(s, view));
    }, [view]), useEffect25(() => {
      if (data === null) return;
      let stage = stageRef.current;
      stage.setData(data), stage.show(prefs.view);
    }, [data]), useEffect25(() => {
      data !== null && stageRef.current?.show(prefs.view);
    }, [prefs.view]), useEffect25(() => {
      stageRef.current?.setPicked(picked);
    }, [picked]), useEffect25(() => {
      let left = legendFloats ? 12 : 236;
      stageRef.current?.setInsets({ l: left, t: 16, r: 64, b: 16 });
    }, [legendFloats]);
    function select(ids, focus2) {
      setPicked(ids), focus2 && ids.length === 1 && requestAnimationFrame(() => stageRef.current?.focus(ids[0]));
    }
    async function mark(set, ids = picked) {
      try {
        accept(await call("marks/save", { ids, set }));
      } catch (e) {
        toast.show("\u6CA1\u6709\u4FDD\u5B58\uFF1A".concat(e.message));
      }
    }
    async function act(endpoint, payload, say, pending) {
      if (!acting) {
        setActing(!0), pending && toast.show(pending, { stay: !0 });
        try {
          let result = await call(endpoint, payload);
          accept(result.map);
          let text = say(result) + (result.bad?.length ? "\uFF0C".concat(result.bad.length, " \u4E2A\u6CA1\u6210\u529F\uFF1A").concat(result.bad[0]) : "");
          result.undo ? toast.show(text, { undo: () => act("trash/restore", { id: result.undo }, () => "\u5DF2\u6062\u590D") }) : toast.show(text);
        } catch (e) {
          toast.show(e.message);
        } finally {
          setActing(!1);
        }
      }
    }
    async function rescan() {
      if (scanning) return;
      setScanning(!0);
      let before = new Set(data?.skills.map((s) => s.id));
      try {
        let next = accept(await call("map/scan")), added = next.skills.filter((s) => !before.has(s.id)).length, gone = [...before].filter((id) => !next.skills.some((s) => s.id === id)).length;
        toast.show(added || gone ? "\u65B0\u589E ".concat(added, " \u4E2A\uFF0C\u6D88\u5931 ").concat(gone, " \u4E2A") : "\u626B\u63CF\u5B8C\u6210\uFF0C\u6CA1\u6709\u589E\u51CF");
      } catch (e) {
        toast.show("\u626B\u63CF\u6CA1\u6709\u5B8C\u6210\uFF1A".concat(e.message));
      } finally {
        setScanning(!1);
      }
    }
    async function checkUpdates() {
      if (checking || !data) return;
      setChecking({ done: 0, total: 0 }), toast.show("\u6B63\u5728\u68C0\u67E5\u66F4\u65B0", { stay: !0 });
      let poll = setInterval(() => {
        call("progress/get").then((p3) => {
          p3?.total && (setChecking(p3), toast.show("\u6B63\u5728\u68C0\u67E5\u66F4\u65B0\uFF0C".concat(p3.done, " / ").concat(p3.total, " \u4E2A\u6765\u6E90"), { stay: !0 }));
        }, () => {
        });
      }, 700);
      try {
        let next = accept(await call("updates/check")), n = (k) => next.skills.filter((s) => s.update === k).length, lack = next.skills.filter((s) => s.copies.some((c) => c.update?.missing)).length;
        toast.show("".concat(n("behind") ? "".concat(n("behind"), " \u4E2A\u6709\u66F4\u65B0") : "\u90FD\u662F\u6700\u65B0\u7684").concat(lack ? "\uFF0C\u5176\u4E2D ".concat(lack, " \u4E2A\u7F3A\u6587\u4EF6") : "").concat(n("failed") ? "\uFF0C".concat(n("failed"), " \u4E2A\u6CA1\u67E5\u5230\uFF0C\u8BE6\u60C5\u91CC\u6709\u539F\u56E0") : ""));
      } catch (e) {
        toast.show("\u68C0\u67E5\u6CA1\u6709\u5B8C\u6210\uFF1A".concat(e.message));
      } finally {
        clearInterval(poll), setChecking(null);
      }
    }
    function toggleFilter(kind, id) {
      setFilter((current) => ({ ...current, [kind]: current[kind] === id ? "" : id })), prefs.view === "mind" && requestAnimationFrame(() => stageRef.current?.fit());
    }
    function onKeyDown(event) {
      if (event.defaultPrevented || event.nativeEvent.isComposing) return;
      let typing = /^(INPUT|TEXTAREA)$/.test(event.target.tagName);
      if (event.key === "Escape") {
        if (typing) {
          event.target.blur(), event.preventDefault();
          return;
        }
        if (legendOpen) {
          setLegendOpen(!1), event.preventDefault();
          return;
        }
        picked.length && (setPicked([]), event.preventDefault());
        return;
      }
      if (typing || event.metaKey || event.ctrlKey || event.altKey || !data || installing) return;
      let zoom = { "+": 1.5, "=": 1.5, "-": 1 / 1.5 }[event.key];
      event.key === "/" ? (event.preventDefault(), searchRef.current?.focus()) : event.key === "n" || event.key === "N" ? (event.preventDefault(), setInstalling(!0)) : zoom ? stageRef.current?.zoom(zoom) : event.key === "0" ? stageRef.current?.fit() : VIEWS2[event.key - 1] && setPrefs({ view: VIEWS2[event.key - 1][0] });
    }
    let filters = Object.values(filter).filter(Boolean).length;
    return h6(
      "main",
      {
        ref: setRoot,
        className: "dshp-skill-map",
        tabIndex: -1,
        "data-app-autofocus": !0,
        "aria-label": "\u6280\u80FD\u5730\u56FE",
        onKeyDown
      },
      h6(dist_exports8.Provider, { delayDuration: 400 }, h6(
        PortalContainer.Provider,
        { value: root },
        h6(
          dist_exports6.Root,
          { className: "skm-frame", value: prefs.view, onValueChange: (value) => setPrefs({ view: value }) },
          h6(
            "header",
            { className: "skm-bar", "data-window-drag": !0, "data-vora-band": !0 },
            h6("h1", { className: "skm-title", "data-vora-band-title": !0 }, "\u6280\u80FD\u5730\u56FE"),
            h6(
              dist_exports6.List,
              { className: "skm-segment", "aria-label": "\u89C6\u56FE", "data-vora-band-tabs": !0 },
              VIEWS2.map(([value, label], i) => h6(dist_exports6.Trigger, { key: value, value, className: "skm-segment-item", title: void 0, "aria-keyshortcuts": String(i + 1) }, label))
            ),
            h6(SkillMapSelect, { label: "\u5206\u7EC4\u65B9\u5F0F", value: prefs.groupKey, options: GROUPS, onValueChange: (groupKey) => {
              setFilter((f) => ({ ...f, facet: "" })), setPrefs({ groupKey });
            } }),
            h6("span", { className: "skm-spacer" }),
            data ? h6(Search, { data, view, query, setQuery, onPick: (id) => select([id], !0), inputRef: searchRef }) : null,
            h6(
              "div",
              { className: "skm-tools" },
              h6(IconButton, { label: "\u5B89\u88C5\u6280\u80FD", keys: "N", disabled: !data, onClick: () => setInstalling(!0) }, h6(AddIcon)),
              h6(IconButton, { label: "\u91CD\u65B0\u626B\u63CF\u672C\u673A", busy: scanning, disabled: !data, onClick: rescan }, h6(RescanIcon)),
              h6(IconButton, { label: checking?.total ? "\u6B63\u5728\u68C0\u67E5\u66F4\u65B0\uFF0C".concat(checking.done, " / ").concat(checking.total) : "\u68C0\u67E5\u66F4\u65B0", busy: !!checking, disabled: !data, onClick: checkUpdates }, h6(UpdateIcon))
            )
          ),
          h6(
            "div",
            { className: "skm-stage", "data-vora-stage-panel": !0 },
            h6(
              "div",
              { className: "skm-body", "data-sheet": sheet && selected.length ? "true" : "false" },
              h6(
                "div",
                { ref: els.box, className: "skm-canvas-box", "aria-busy": data === null || void 0, inert: sheet && selected.length ? "" : void 0 },
                h6("canvas", { ref: els.map, className: "skm-canvas", "aria-label": "\u6280\u80FD\u5730\u56FE\uFF0C\u62D6\u52A8\u79FB\u52A8\uFF0C\u6309\u4F4F Command \u6EDA\u52A8\u7F29\u653E\uFF0C\u70B9\u6280\u80FD\u770B\u8BE6\u60C5" }),
                h6("canvas", { ref: els.fly, className: "skm-canvas skm-fly", "aria-hidden": !0 }),
                h6("div", { ref: els.names, className: "skm-names" }),
                h6("div", { ref: els.peek, className: "skm-peek", "aria-hidden": !0 }),
                h6("span", { ref: els.probe, className: "skm-probe", "aria-hidden": !0 }),
                data === null && loadError === null ? h6("div", { className: "skm-wait" }, h6(SpinnerIcon, { className: "skm-spin" })) : null,
                loadError === null ? null : h6("div", { className: "skm-load-error", role: "alert" }, h6(AlertIcon), h6("span", null, loadError)),
                data === null ? null : legendFloats ? h6(
                  dist_exports3.Root,
                  { open: legendOpen, onOpenChange: setLegendOpen },
                  h6(dist_exports3.Trigger, { className: "skm-filter-button", "aria-label": filters ? "\u7B5B\u9009\uFF0C\u5DF2\u5F00 ".concat(filters, " \u4E2A") : "\u7B5B\u9009" }, h6(FilterIcon), filters ? h6("span", null, filters) : null),
                  h6(dist_exports3.Portal, { container: root }, h6(
                    dist_exports3.Content,
                    { className: "skm-menu skm-legend-popover", align: "start", sideOffset: 6, collisionPadding: 12, "aria-label": "\u7B5B\u9009" },
                    h6(Legend, { data, view, onToggle: toggleFilter })
                  ))
                ) : h6("nav", { className: "skm-legend", "aria-label": "\u7B5B\u9009" }, h6(Legend, { data, view, onToggle: toggleFilter })),
                data === null ? null : h6(
                  "div",
                  { className: "skm-zoom", role: "group", "aria-label": "\u7F29\u653E" },
                  h6(IconButton, { label: "\u653E\u5927", keys: "+", size: "sm", side: "left", onClick: () => stageRef.current?.zoom(1.5) }, h6(ZoomInIcon)),
                  h6(IconButton, { label: "\u7F29\u5C0F", keys: "-", size: "sm", side: "left", onClick: () => stageRef.current?.zoom(1 / 1.5) }, h6(ZoomOutIcon)),
                  h6(IconButton, { label: "\u770B\u5168\u56FE", keys: "0", size: "sm", side: "left", onClick: () => stageRef.current?.fit() }, h6(FitIcon))
                )
              ),
              data && selected.length ? h6(DetailPanel, {
                data,
                all: selected,
                sheet,
                busy: acting,
                call,
                onClose: () => setPicked([]),
                onSelect: (ids, { focus: focus2 }) => select(ids, focus2),
                onMark: mark,
                onAct: act
              }) : null
            ),
            h6(Toast, { toast })
          ),
          data ? h6(InstallDialog, {
            open: installing,
            onOpenChange: setInstalling,
            data,
            call,
            agents: prefs.agents,
            onAgents: (agents) => setPrefs({ agents }),
            onDone: (map, names, text) => {
              let next = accept(map), ids = names.filter((n) => next.skills.some((s) => s.id === n));
              ids.length && select(ids, ids.length === 1), toast.show(text);
            }
          }) : null
        )
      ))
    );
  };
}

// vora/packages/dsh-skill-map/dsh/ui/styles.js
var SKILL_MAP_CSS = '\n.dshp-skill-map{\n  --skm-t1:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#171c26,#f1f4f9)));\n  --skm-t2:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#39465b,#c3ccdb)));\n  --skm-t3:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#586579,#aab7ca)));\n  --skm-line:var(--vora-line,var(--dsw-alias-border-l1,light-dark(#e0e5ec,#35404e)));\n  --skm-line2:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(#b8c1cd,#56616f)));\n  --skm-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(rgb(23 28 38 / 5%),rgb(241 244 249 / 6%))));\n  --skm-press:var(--dsw-alias-interactive-bg-active,light-dark(rgb(23 28 38 / 9%),rgb(241 244 249 / 10%)));\n  --skm-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.16)));\n  --skm-surface:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));\n  --skm-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#245bdb,#8eafff)));\n  --skm-primary:var(--vora-primary,var(--dsw-alias-button-primary-fill,#171c26));\n  --skm-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,#39465b));\n  --skm-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,#fff));\n  --skm-warn:var(--vora-warning,var(--dsw-alias-state-warn-primary,light-dark(#a15c00,#ffb300)));\n  --skm-error:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#c2261b,#ff6b5e)));\n  --skm-shelf1:color-mix(in srgb,var(--skm-t1) 3%,transparent);\n  --skm-shelf2:color-mix(in srgb,var(--skm-t1) 5%,transparent);\n  --skm-radius-action:var(--vora-radius-button,var(--dsw-radius-sm,8px));\n  --skm-radius-input:var(--vora-radius-input,8px);--skm-radius-sm:var(--vora-radius-sm,8px);--skm-radius-card:var(--vora-radius-card,12px);\n  --skm-float:var(--vora-glass-panel,var(--dsw-specific-menu,var(--skm-surface)));\n  --skm-float-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));\n  --skm-float-shadow:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 4px 16px rgb(0 0 0 / 15%)));\n  --skm-mono:ui-monospace,"SF Mono",Menlo,monospace;\n  --skm-layer-sheet:3;--skm-layer-scrim:60;--skm-layer-modal:61;--skm-layer-float:70;\n  --skm-instant:80ms;--skm-fast:150ms;--skm-base:200ms;\n  --skm-ease-out:cubic-bezier(.16,1,.3,1);--skm-ease-in:cubic-bezier(.4,0,1,1);--skm-ease-move:cubic-bezier(.4,0,.2,1);\n  container:skillmap/inline-size;\n  position:relative;display:block;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:clip;\n  background:transparent;color:var(--skm-t1);\n  font:400 13px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",sans-serif)\n}\n.dshp-skill-map *,.dshp-skill-map *::before,.dshp-skill-map *::after{box-sizing:border-box}\n.dshp-skill-map:focus,.dshp-skill-map :focus,.dshp-skill-map:focus-visible,.dshp-skill-map :focus-visible{outline:none}\n:where(.dshp-skill-map) :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}\n:where(.dshp-skill-map) :where(button:not(:disabled)){cursor:pointer}\n.dshp-skill-map [hidden]{display:none!important}\n\n.skm-frame{display:flex;flex-direction:column;height:100%;min-height:0}\n/* macOS Desktop puts the window controls over the top-left corner once the sidebar collapses. */\n.skm-bar{--skm-bar-gutter:20px;container:bar/inline-size;gap:12px;min-width:0;padding-inline:max(var(--skm-bar-gutter),var(--dsh-frame-leading-clearance,0px)) var(--skm-bar-gutter)}\n.skm-title{flex:none;margin:0;font-size:15px;font-weight:600;white-space:nowrap}\n.skm-spacer{flex:1;min-width:0}\n.skm-tools{display:flex;flex:none;gap:4px}\n.skm-bar .skm-icon-button{width:28px;height:28px}\n.skm-segment{display:inline-flex;flex:none;gap:2px;height:32px;padding:2px;border-radius:var(--skm-radius-input);background:color-mix(in srgb,var(--skm-t1) 6%,transparent)}\n.skm-segment-item{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 12px;border:1px solid transparent;border-radius:var(--skm-radius-sm);background:transparent;color:var(--skm-t2);font-size:13px;font-weight:500;white-space:nowrap;transition:background-color var(--skm-base) var(--skm-ease-move),color var(--skm-fast) var(--skm-ease-out)}\n.skm-segment-item:hover{color:var(--skm-t1)}\n.skm-segment-item[data-state="active"]{background:color-mix(in srgb,var(--skm-t1) 10%,transparent);color:var(--skm-t1)}\n\n.skm-select-trigger{display:inline-flex;flex:none;align-items:center;gap:6px;height:32px;padding:0 10px 0 12px;border:1px solid transparent;border-radius:var(--skm-radius-action);background:transparent;color:var(--skm-t1);font-size:13px;font-weight:500;white-space:nowrap}\n.skm-select-trigger:hover,.skm-select-trigger[data-state="open"]{background:var(--skm-hover)}\n.skm-chevron{flex:none;color:var(--skm-t3);transition:transform var(--skm-base) var(--skm-ease-out)}\n[data-state="open"]>.skm-chevron,[aria-expanded="true"]>.skm-chevron{transform:rotate(180deg)}\n\n.skm-search{position:relative;display:flex;flex:0 1 240px;align-items:center;min-width:120px;height:32px;padding:0 8px 0 10px;border-radius:var(--skm-radius-input);background:color-mix(in srgb,var(--skm-t1) 6%,transparent)}\n.skm-search-icon{flex:none;color:var(--skm-t3)}\n.skm-search-input{flex:1;min-width:0;height:100%;margin:0 6px;padding:0;border:0;background:transparent;color:var(--skm-t1);font:inherit;outline:none}\n.skm-search-input::placeholder{color:var(--skm-t3)}\n.skm-search-input::-webkit-search-cancel-button{display:none}\n.skm-search-input:focus+.skm-search-key{display:none}\n.skm-kbd{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;margin-left:6px;padding:0 4px;border-radius:4px;background:color-mix(in srgb,currentColor 14%,transparent);font:500 11px/1 var(--skm-mono)}\n.skm-search-key{margin-left:0;color:var(--skm-t3)}\n.skm-menu.skm-hits{width:min(360px,calc(100vw - 24px));max-width:min(360px,calc(100vw - 24px));max-height:420px}\n.skm-menu-item.skm-hit{flex-direction:column;align-items:flex-start;justify-content:center;gap:0;width:100%;min-height:44px;padding:6px 10px;border:0;background:transparent;text-align:left}\n.skm-hit:is(:hover,:focus){background:var(--skm-hover)}\n.skm-hit b{font-weight:600}\n.skm-hit small{max-width:100%;overflow:hidden;color:var(--skm-t2);font-size:12px;text-overflow:ellipsis;white-space:nowrap}\n.skm-hits-empty{margin:0;padding:10px;color:var(--skm-t3)}\n\n.skm-button{position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;height:32px;padding:0 24px;border:1px solid transparent;border-radius:var(--skm-radius-action);background:transparent;color:var(--skm-t1);font-size:13px;font-weight:500;line-height:1;white-space:nowrap;transition:background-color var(--skm-fast) var(--skm-ease-out),color var(--skm-fast) var(--skm-ease-out)}\n.skm-button-label{display:inline-flex;align-items:center;gap:6px}\n.skm-button[data-size="sm"]{height:28px;padding:0 12px}\n.skm-button[data-variant="primary"]{background:var(--skm-primary);color:var(--skm-on-primary)}\n.skm-button[data-variant="primary"]:hover:not(:disabled,[aria-busy="true"]){background:var(--skm-primary-hover)}\n.skm-button[data-variant="secondary"]{border-color:var(--skm-line2)}\n.skm-button[data-variant="quiet"]{color:var(--skm-t2)}\n.skm-button[data-variant="danger"]{border-color:var(--skm-line2);color:var(--skm-error)}\n.skm-button:is([data-variant="secondary"],[data-variant="quiet"],[data-variant="danger"]):hover:not(:disabled,[aria-busy="true"]){background:var(--skm-hover)}\n.skm-button:active:not(:disabled,[aria-busy="true"]){background-clip:padding-box}\n.skm-button:disabled{opacity:.4}\n.skm-button[aria-busy="true"]{cursor:progress}\n.skm-button[aria-busy="true"] .skm-button-label{opacity:0}\n.skm-button-spinner{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}\n.skm-spin{animation:skm-spin 1s linear infinite}\n@keyframes skm-spin{to{transform:rotate(360deg)}}\n.skm-icon-button{display:inline-flex;flex:none;align-items:center;justify-content:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--skm-t2);transition:background-color var(--skm-fast) var(--skm-ease-out),color var(--skm-fast) var(--skm-ease-out)}\n.skm-icon-button[data-size="sm"]{width:32px;height:32px}\n.skm-icon-button[data-size="xs"]{width:24px;height:24px}\n.skm-icon-button:hover:not(:disabled){background:var(--skm-hover);color:var(--skm-t1)}\n.skm-icon-button:active:not(:disabled){background:var(--skm-press)}\n.skm-icon-button:disabled{opacity:.4}\n.skm-icon-button[aria-busy="true"]{cursor:progress}\n.skm-tooltip{z-index:var(--skm-layer-float);display:flex;align-items:center;max-width:320px;padding:4px 8px;border-radius:var(--skm-radius-sm);background:var(--vora-ink,var(--dsw-alias-tooltip-bg,#171c26));color:var(--vora-canvas,#fff);font-size:12px;font-weight:500;line-height:1.5;animation:skm-fade-in var(--skm-fast) var(--skm-ease-out)}\n.skm-link{color:var(--skm-link);text-decoration:none}\n.skm-link:hover{text-decoration:underline;text-underline-offset:3px}\n\n.skm-menu{z-index:var(--skm-layer-float);min-width:max(8em,var(--radix-popover-trigger-width,0px));max-width:min(320px,calc(100vw - 24px));overflow:auto;padding:6px;border:0;border-radius:var(--skm-radius-card);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);color:var(--skm-t1);font-size:13px;animation:skm-fade-in var(--skm-fast) var(--skm-ease-out)}\n.skm-menu[data-state="closed"]{animation:skm-fade-out var(--skm-instant) var(--skm-ease-in)}\n.skm-select-content{min-width:var(--radix-select-trigger-width);max-height:var(--radix-select-content-available-height)}\n.skm-menu-item{position:relative;display:flex;align-items:center;gap:8px;min-height:34px;padding:0 10px;border-radius:var(--skm-radius-input);outline:none;cursor:pointer;user-select:none}\n.skm-menu-item[data-highlighted]{background:var(--skm-hover)}\n.skm-menu-check{display:inline-flex;flex:none;width:14px;margin-left:auto;color:var(--skm-link)}\n@keyframes skm-fade-in{from{opacity:0;transform:translateY(-4px)}}\n@keyframes skm-fade-out{to{opacity:0}}\n@keyframes skm-fade{from{opacity:0}}\n\n.skm-stage{position:relative;flex:1;display:flex;flex-direction:column;min-height:0;min-width:0}\n.skm-body{position:relative;flex:1;display:flex;min-height:0;min-width:0}\n.skm-canvas-box{position:relative;flex:1;min-width:0;min-height:0;overflow:hidden}\n.skm-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}\n.skm-canvas.is-over{cursor:pointer}\n.skm-canvas.is-dragging{cursor:grabbing}\n.skm-fly{pointer-events:none}\n.skm-probe{position:absolute;width:0;height:0;overflow:hidden;pointer-events:none}\n/* Not covered by reduced motion: the transition only signals a theme change to the canvas. */\n.dshp-skill-map .skm-probe-watch{color:var(--skm-t1);transition:color 1ms linear!important}\n.skm-names{position:absolute;inset:0;pointer-events:none}\n.skm-island{position:absolute;top:0;left:0;display:inline-flex;align-items:baseline;gap:6px;padding:2px 10px;border:0;border-radius:999px;background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);color:var(--skm-t1);font-size:13px;font-weight:600;white-space:nowrap;pointer-events:auto;transition:opacity var(--skm-base) var(--skm-ease-out)}\n.skm-island:hover{background:var(--skm-surface)}\n.skm-island span{color:var(--skm-t3);font-size:12px;font-weight:400}\n.skm-peek{position:absolute;top:0;left:0;z-index:2;width:max-content;max-width:280px;padding:8px 12px;border-radius:var(--skm-radius-card);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);opacity:0;pointer-events:none;transition:opacity var(--skm-fast) var(--skm-ease-out)}\n.skm-peek.is-on{opacity:1}\n.skm-peek b{display:block;font-weight:600}\n.skm-peek p{display:-webkit-box;margin:2px 0 0;overflow:hidden;color:var(--skm-t2);font-size:12px;-webkit-box-orient:vertical;-webkit-line-clamp:3}\n.skm-wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--skm-t3);animation:skm-fade var(--skm-base) var(--skm-ease-out) 160ms both}\n.skm-load-error{position:absolute;top:50%;left:50%;display:flex;align-items:center;gap:8px;max-width:min(480px,calc(100% - 32px));padding:12px 16px;border-radius:var(--skm-radius-card);background:var(--skm-surface);color:var(--skm-error);transform:translate(-50%,-50%)}\n\n.skm-legend{position:absolute;top:16px;bottom:16px;left:16px;display:flex;flex-direction:column;width:208px;overflow:auto;padding:6px;border-radius:var(--skm-radius-card);background:var(--skm-surface);scrollbar-width:none}\n.skm-legend:not(:hover) .skm-legend-group{opacity:.92}\n.skm-legend-groups{display:flex;flex-direction:column;gap:6px}\n.skm-legend-group{display:flex;flex-direction:column}\n.skm-legend-group+.skm-legend-group{padding-top:6px;border-top:1px solid var(--skm-line)}\n.skm-legend-row{display:flex;align-items:center;gap:8px;min-height:30px;padding:0 10px;border:0;border-radius:var(--skm-radius-input);background:transparent;color:var(--skm-t2);text-align:left}\n.skm-legend-row:hover{background:var(--skm-hover);color:var(--skm-t1)}\n.skm-legend-row[aria-pressed="true"]{background:var(--skm-selected);color:var(--skm-t1);font-weight:500}\n.skm-legend-row[data-empty="true"]{opacity:.45}\n.skm-legend-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.skm-legend-count{flex:none;color:var(--skm-t3);font-size:12px;font-variant-numeric:tabular-nums}\n.skm-legend-popover{width:240px;max-height:min(480px,var(--radix-popover-content-available-height))}\n.skm-filter-button{position:absolute;top:12px;left:12px;display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 10px;border:0;border-radius:var(--skm-radius-action);background:var(--skm-surface);color:var(--skm-t1);font-size:13px;font-weight:500}\n.skm-filter-button span{color:var(--skm-t2)}\n.skm-zoom{position:absolute;right:16px;bottom:16px;display:flex;flex-direction:column;gap:2px;padding:4px;border-radius:999px;background:var(--skm-surface)}\n\n.skm-detail{flex:0 0 440px;display:flex;flex-direction:column;min-width:0;min-height:0;border-left:1px solid var(--skm-line);background:var(--skm-surface);outline:none}\n.skm-detail[data-sheet="true"]{position:absolute;inset:0 0 0 auto;z-index:var(--skm-layer-sheet);width:min(440px,100%);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);animation:skm-sheet-in var(--skm-base) var(--skm-ease-out)}\n@keyframes skm-sheet-in{from{opacity:0;transform:translateX(8px)}}\n.skm-detail-head{flex:none;display:flex;align-items:center;gap:8px;height:52px;padding:0 12px 0 20px;border-bottom:1px solid var(--skm-line)}\n.skm-detail-title{flex:1;min-width:0;margin:0;overflow:hidden;font-size:16px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}\n.skm-detail-scroll{flex:1;display:flex;flex-direction:column;gap:20px;min-height:0;overflow:auto;padding:16px 20px 24px}\n.skm-detail-foot{padding-top:4px}\n.skm-section{display:flex;flex-direction:column;gap:8px;min-width:0}\n.skm-section-title{margin:0;color:var(--skm-t3);font-size:12px;font-weight:500}\n.skm-status{display:flex;flex-direction:column;gap:4px}\n.skm-status p,.skm-update p,.skm-section p{margin:0;overflow-wrap:anywhere}\n.skm-status:empty{display:none}\n.skm-bad{color:var(--skm-error)}\n.skm-chips{display:flex;flex-wrap:wrap;gap:6px}\n.skm-chip{display:inline-flex;align-items:center;gap:4px;height:28px;max-width:100%;padding:0 10px;border:1px solid var(--skm-line);border-radius:999px;background:transparent;color:var(--skm-t1);font-size:12.5px;white-space:nowrap;transition:background-color var(--skm-fast) var(--skm-ease-out)}\n.skm-chip:hover:not(:disabled){background:var(--skm-hover)}\n.skm-chip[aria-pressed="true"]{border-color:transparent;background:var(--skm-selected);font-weight:500}\n.skm-chip:disabled{opacity:.45}\n.skm-chip.is-off{color:var(--skm-t3)}\n.skm-chip-count{color:var(--skm-t3)}\n.skm-kind::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--skm-tone)}\n.skm-kind[aria-pressed="true"].is-guess{border-color:var(--skm-line2);border-style:dashed;background:transparent}\n.skm-tag{padding-right:6px}\n.skm-tag svg{color:var(--skm-t3)}\n.skm-newtag{width:88px;height:28px;padding:0 10px;border:1px dashed var(--skm-line2);border-radius:999px;background:transparent;color:var(--skm-t1);font:inherit;font-size:12.5px;outline:none}\n.skm-newtag:focus{border-style:solid}\n.skm-textarea{width:100%;min-height:56px;padding:8px 10px;border:1px solid var(--skm-line2);border-radius:var(--skm-radius-input);background:transparent;color:var(--skm-t1);font:inherit;resize:vertical;outline:none}\n.skm-textarea:focus{border-color:var(--skm-t2)}\n.skm-update{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:10px 12px;border-radius:var(--skm-radius-card);background:color-mix(in srgb,var(--skm-t1) 4%,transparent)}\n.skm-command{display:flex;align-items:center;gap:4px;width:100%;padding:4px 4px 4px 10px;border-radius:var(--skm-radius-input);background:color-mix(in srgb,var(--skm-t1) 6%,transparent)}\n.skm-command code{flex:1;min-width:0;overflow:hidden;font:12px var(--skm-mono);text-overflow:ellipsis;white-space:nowrap}\n.skm-copy{display:flex;align-items:flex-start;gap:8px}\n.skm-copy+.skm-copy{padding-top:8px;border-top:1px solid var(--skm-line)}\n.skm-copy-text{flex:1;min-width:0}\n.skm-copy-text p{color:var(--skm-t2);font-size:12px}\n.skm-copy-text em{margin-left:8px;color:var(--skm-warn);font-size:12px;font-style:normal}\n.skm-path{font-family:var(--skm-mono);overflow-wrap:anywhere}\n.skm-desc{color:var(--skm-t2)}\n.skm-disclosure{display:inline-flex;align-items:center;gap:6px;align-self:flex-start;padding:0;border:0;background:transparent;color:var(--skm-t2);font-weight:500}\n.skm-disclosure:hover{color:var(--skm-t1)}\n.skm-text{max-height:420px;margin:0;overflow:auto;padding:12px;border-radius:var(--skm-radius-card);background:color-mix(in srgb,var(--skm-t1) 4%,transparent);font:12px/1.6 var(--skm-mono);white-space:pre-wrap;overflow-wrap:anywhere}\n\n.skm-overlay{position:absolute;inset:0;z-index:var(--skm-layer-scrim);background:var(--vora-scrim,var(--dsw-alias-bg-mask-1,light-dark(rgb(0 0 0 / 50%),rgb(0 0 0 / 70%))));-webkit-backdrop-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));backdrop-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));animation:skm-fade var(--skm-fast) var(--skm-ease-out)}\n.skm-overlay[data-state="closed"]{animation:skm-fade-out var(--skm-fast) var(--skm-ease-in)}\n.skm-dialog{position:absolute;top:50%;left:50%;z-index:var(--skm-layer-modal);display:flex;flex-direction:column;gap:16px;width:min(560px,calc(100% - 32px));max-height:calc(100% - 32px);overflow:auto;padding:20px;border:1px solid var(--vora-edge-float,var(--skm-line));border-radius:var(--skm-radius-card);background:var(--vora-elevate,var(--dsw-alias-bg-layer-1,light-dark(#fff,#151c25)));box-shadow:var(--skm-float-shadow);color:var(--skm-t1);transform:translate(-50%,-50%);outline:none;animation:skm-dialog-in 250ms var(--skm-ease-out)}\n.skm-dialog[data-state="closed"]{animation:skm-fade-out var(--skm-fast) var(--skm-ease-in)}\n@keyframes skm-dialog-in{from{opacity:0;transform:translate(-50%,calc(-50% + 8px)) scale(.96)}}\n.skm-dialog-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:-4px -8px -4px 0}\n.skm-dialog-title{margin:0;font-size:16px;font-weight:600;line-height:1.5}\n.skm-source{display:flex;gap:8px}\n.skm-input{flex:1;min-width:0;height:32px;padding:0 10px;border:1px solid var(--skm-line2);border-radius:var(--skm-radius-input);background:transparent;color:var(--skm-t1);font:inherit;outline:none}\n.skm-input:focus{border-color:var(--skm-t2)}\n.skm-found-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:28px;color:var(--skm-t2)}\n.skm-found{display:flex;flex-direction:column;max-height:300px;overflow:auto;margin:-4px -6px}\n.skm-found-item{display:grid;grid-template-columns:20px 1fr auto;column-gap:8px;align-items:center;padding:8px 6px;border:0;border-radius:var(--skm-radius-input);background:transparent;text-align:left}\n.skm-found-item:hover:not(:disabled){background:var(--skm-hover)}\n.skm-found-item:disabled{opacity:.55;cursor:default}\n.skm-found-item small{grid-column:2/4;display:-webkit-box;overflow:hidden;color:var(--skm-t2);font-size:12px;-webkit-box-orient:vertical;-webkit-line-clamp:2}\n.skm-found-item em{color:var(--skm-t3);font-size:12px;font-style:normal;white-space:nowrap}\n.skm-found-check{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;border:1px solid var(--skm-line2);border-radius:4px;color:var(--skm-on-primary)}\n.skm-found-item[aria-pressed="true"] .skm-found-check{border-color:transparent;background:var(--skm-primary)}\n.skm-install-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}\n.skm-hint{margin:-8px 0 0;color:var(--skm-t3);font-size:12px}\n.skm-bin{display:flex;flex-direction:column}\n.skm-bin-row{display:flex;align-items:center;gap:12px;min-height:40px;border-top:1px solid var(--skm-line)}\n.skm-bin-row b{flex:1;min-width:0;overflow:hidden;font-weight:500;text-overflow:ellipsis;white-space:nowrap}\n.skm-bin-row small{color:var(--skm-t3)}\n\n.skm-toast{position:absolute;bottom:24px;left:50%;z-index:var(--skm-layer-float);display:flex;align-items:center;gap:12px;max-width:min(560px,calc(100% - 32px));min-height:40px;overflow:hidden;padding:8px 8px 8px 16px;border:1px solid var(--vora-edge-float,var(--skm-line));border-radius:var(--skm-radius-card);background:var(--skm-float);-webkit-backdrop-filter:var(--skm-float-filter);backdrop-filter:var(--skm-float-filter);box-shadow:var(--skm-float-shadow);transform:translateX(-50%);animation:skm-toast-in var(--skm-base) var(--skm-ease-out)}\n.skm-toast:not(:has(.skm-toast-action)){padding-right:16px}\n@keyframes skm-toast-in{from{opacity:0;transform:translate(-50%,8px)}}\n.skm-toast-text{min-width:0}\n.skm-toast-action{flex:none;height:28px;padding:0 12px;border:0;border-radius:var(--skm-radius-action);background:transparent;color:var(--skm-link);font-weight:500}\n.skm-toast-action:hover{background:var(--skm-hover)}\n.skm-toast-timer{position:absolute;left:0;bottom:0;width:100%;height:2px;background:color-mix(in srgb,var(--skm-t1) 24%,transparent);transform-origin:left;animation:skm-countdown linear forwards}\n.skm-toast[data-paused="true"] .skm-toast-timer{animation-play-state:paused}\n@keyframes skm-countdown{to{transform:scaleX(0)}}\n\n@container skillmap (max-width:640px){\n  .skm-bar{--skm-bar-gutter:16px;gap:8px}\n  .skm-search{flex-basis:160px}\n}\n@container bar (max-width:560px){\n  .skm-bar>.skm-title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}\n}\n@container bar (max-width:440px){\n  .skm-search-key{display:none}\n  .skm-search{min-width:80px}\n}\n@media (pointer:coarse){\n  .skm-icon-button[data-size="xs"]{position:relative}\n  .skm-icon-button[data-size="xs"]::after{content:"";position:absolute;inset:-12px}\n}\n@media (prefers-reduced-motion:reduce){\n  .dshp-skill-map *,.dshp-skill-map *::before,.dshp-skill-map *::after{transition:none!important;animation:none!important}\n}\n';

// vora/packages/dsh-skill-map/dsh/client.source.js
var CSS_ID = "@dsh-plugins/dsh-skill-map/client.css";
function ensureCss() {
  if (document.querySelector('style[data-plugin-css="'.concat(CSS_ID, '"]'))) return;
  let tag = document.createElement("style");
  tag.dataset.plugin = "@dsh-plugins/dsh-skill-map", tag.dataset.pluginCss = CSS_ID, tag.textContent = SKILL_MAP_CSS, document.head.appendChild(tag);
}
function removeCss() {
  document.querySelector('style[data-plugin-css="'.concat(CSS_ID, '"]'))?.remove();
}
function apply(ctx) {
  ctx.inject(["assistantApps", "connection"], (scope) => {
    ensureCss();
    let component = createSkillMapApp({ call: createCall(scope.connection.rpc) }), unregister = scope.assistantApps.register({ id: "dsh-skill-map", label: "\u6280\u80FD\u5730\u56FE", order: 40, icon: (h7) => h7(AppIcon), component, companionConversation: !0 });
    scope.effect(() => () => {
      unregister(), removeCss();
    }, "dsh-skill-map: browser lifecycle");
  });
}
var inject = [];

    })(module, exports, require)
    return module.exports
  },
})
