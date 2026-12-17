// Generated from packages/dsh-win-aigc/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-win-aigc",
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

// packages/dsh-win-aigc/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);

// packages/dsh-win-aigc/dsh/ui/app.js
var React47 = __toESM(require("react"), 1);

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
function arrayRemove(array, item) {
  let updatedArray = [...array], index2 = updatedArray.indexOf(item);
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

// node_modules/@radix-ui/react-use-size/dist/index.mjs
var React28 = __toESM(require("react"), 1);
var __defProp19 = Object.defineProperty, __name18 = (target, value) => __defProp19(target, "name", { value, configurable: !0 });
function useSize(element) {
  let [size4, setSize] = React28.useState(void 0);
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
__name18(useSize, "useSize");

// node_modules/@radix-ui/react-popper/dist/index.mjs
var React31 = __toESM(require("react"), 1);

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
var React29 = __toESM(require("react"), 1), import_react2 = require("react"), ReactDOM3 = __toESM(require("react-dom"), 1), isClient = typeof document < "u", noop = function() {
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
  let ref = React29.useRef(value);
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
  } = options2, [data, setData] = React29.useState({
    x: 0,
    y: 0,
    strategy,
    placement,
    middlewareData: {},
    isPositioned: !1
  }), [latestMiddleware, setLatestMiddleware] = React29.useState(middleware);
  deepEqual(latestMiddleware, middleware) || setLatestMiddleware(middleware);
  let [_reference, _setReference] = React29.useState(null), [_floating, _setFloating] = React29.useState(null), setReference = React29.useCallback((node) => {
    node !== referenceRef.current && (referenceRef.current = node, _setReference(node));
  }, []), setFloating = React29.useCallback((node) => {
    node !== floatingRef.current && (floatingRef.current = node, _setFloating(node));
  }, []), referenceEl = externalReference || _reference, floatingEl = externalFloating || _floating, referenceRef = React29.useRef(null), floatingRef = React29.useRef(null), dataRef = React29.useRef(data), hasWhileElementsMounted = whileElementsMounted != null, whileElementsMountedRef = useLatestRef(whileElementsMounted), platformRef = useLatestRef(platform2), openRef = useLatestRef(open), update = React29.useCallback(() => {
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
  let isMountedRef = React29.useRef(!1);
  index(() => (isMountedRef.current = !0, () => {
    isMountedRef.current = !1;
  }), []), index(() => {
    if (referenceEl && (referenceRef.current = referenceEl), floatingEl && (floatingRef.current = floatingEl), referenceEl && floatingEl) {
      if (whileElementsMountedRef.current)
        return whileElementsMountedRef.current(referenceEl, floatingEl, update);
      update();
    }
  }, [referenceEl, floatingEl, update, whileElementsMountedRef, hasWhileElementsMounted]);
  let refs = React29.useMemo(() => ({
    reference: referenceRef,
    floating: floatingRef,
    setReference,
    setFloating
  }), [setReference, setFloating]), elements = React29.useMemo(() => ({
    reference: referenceEl,
    floating: floatingEl
  }), [referenceEl, floatingEl]), floatingStyles = React29.useMemo(() => {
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
  return React29.useMemo(() => ({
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
var React30 = __toESM(require("react"), 1);
var import_jsx_runtime10 = require("react/jsx-runtime"), __defProp20 = Object.defineProperty, __name19 = (target, value) => __defProp20(target, "name", { value, configurable: !0 }), Arrow = /* @__PURE__ */ React30.forwardRef(
  /* @__PURE__ */ __name19(function(props, forwardedRef) {
    let { children, width = 10, height = 5, ...arrowProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
      Primitive.svg,
      {
        ...arrowProps,
        ref: forwardedRef,
        width,
        height,
        viewBox: "0 0 30 10",
        preserveAspectRatio: "none",
        children: props.asChild ? children : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("polygon", { points: "0,0 30,0 15,10" })
      }
    );
  }, "Arrow")
), Root2 = Arrow;

// node_modules/@radix-ui/react-popper/dist/index.mjs
var import_jsx_runtime11 = require("react/jsx-runtime"), __defProp21 = Object.defineProperty, __name20 = (target, value) => __defProp21(target, "name", { value, configurable: !0 });
var POPPER_NAME = "Popper", [createPopperContext, createPopperScope] = createContextScope(POPPER_NAME), [PopperProvider, usePopperContext] = createPopperContext(POPPER_NAME), Popper = /* @__PURE__ */ __name20((props) => {
  let { __scopePopper, children } = props, [anchor, setAnchor] = React31.useState(null), [placementState, setPlacementState] = React31.useState(void 0);
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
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
}, "Popper"), ANCHOR_NAME = "PopperAnchor", PopperAnchor = /* @__PURE__ */ React31.forwardRef(
  /* @__PURE__ */ __name20(function(props, forwardedRef) {
    let { __scopePopper, virtualRef, ...anchorProps } = props, context = usePopperContext(ANCHOR_NAME, __scopePopper), ref = React31.useRef(null), onAnchorChange = context.onAnchorChange, callbackRef = React31.useCallback(
      (node) => {
        ref.current = node, node && onAnchorChange(node);
      },
      [onAnchorChange]
    ), composedRefs = useComposedRefs(forwardedRef, callbackRef), anchorRef = React31.useRef(null);
    React31.useEffect(() => {
      if (!virtualRef)
        return;
      let previousAnchor = anchorRef.current;
      anchorRef.current = virtualRef.current, previousAnchor !== anchorRef.current && onAnchorChange(anchorRef.current);
    });
    let sideAndAlign = context.placementState && getSideAndAlignFromPlacement(context.placementState), placedSide = sideAndAlign?.[0], placedAlign = sideAndAlign?.[1];
    return virtualRef ? null : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
      Primitive.div,
      {
        "data-radix-popper-side": placedSide,
        "data-radix-popper-align": placedAlign,
        ...anchorProps,
        ref: composedRefs
      }
    );
  }, "PopperAnchor")
), CONTENT_NAME = "PopperContent", [PopperContentProvider, useContentContext] = createPopperContext(CONTENT_NAME), PopperContent = /* @__PURE__ */ React31.forwardRef(
  /* @__PURE__ */ __name20(function(props, forwardedRef) {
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
    } = props, context = usePopperContext(CONTENT_NAME, __scopePopper), [content, setContent] = React31.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [arrow4, setArrow] = React31.useState(null), arrowSize = useSize(arrow4), arrowWidth = arrowSize?.width ?? 0, arrowHeight = arrowSize?.height ?? 0, desiredPlacement = side + (align !== "center" ? "-" + align : ""), collisionPadding = typeof collisionPaddingProp == "number" ? collisionPaddingProp : { top: 0, right: 0, bottom: 0, left: 0, ...collisionPaddingProp }, boundary = Array.isArray(collisionBoundary) ? collisionBoundary : [collisionBoundary], hasExplicitBoundaries = boundary.length > 0, detectOverflowOptions = {
      padding: collisionPadding,
      boundary: boundary.filter(isNotNull),
      // with `strategy: 'fixed'`, this is the only way to get it to respect boundaries
      altBoundary: hasExplicitBoundaries
    }, { refs, floatingStyles, placement, isPositioned, middlewareData } = useFloating({
      // default to `fixed` strategy so users don't have to pick and we also avoid focus scroll issues
      strategy: "fixed",
      placement: desiredPlacement,
      whileElementsMounted: /* @__PURE__ */ __name20((...args) => autoUpdate(...args, {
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
          apply: /* @__PURE__ */ __name20(({ elements, rects, availableWidth, availableHeight }) => {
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
    let arrowX = middlewareData.arrow?.x, arrowY = middlewareData.arrow?.y, cannotCenterArrow = middlewareData.arrow?.centerOffset !== 0, [contentZIndex, setContentZIndex] = React31.useState();
    return useLayoutEffect2(() => {
      content && setContentZIndex(window.getComputedStyle(content).zIndex);
    }, [content]), /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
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
        children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          PopperContentProvider,
          {
            scope: __scopePopper,
            placedSide,
            placedAlign,
            onArrowChange: setArrow,
            arrowX,
            arrowY,
            shouldHideArrow: cannotCenterArrow,
            children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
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
}, PopperArrow = /* @__PURE__ */ React31.forwardRef(
  /* @__PURE__ */ __name20(function(props, forwardedRef) {
    let { __scopePopper, ...arrowProps } = props, contentContext = useContentContext(ARROW_NAME, __scopePopper), baseSide = OPPOSITE_SIDE[contentContext.placedSide];
    return (
      // we have to use an extra wrapper because `ResizeObserver` (used by `useSize`)
      // doesn't report size as we'd expect on SVG elements.
      // it reports their bounding box which is effectively the largest path inside the SVG.
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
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
          children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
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
__name20(isNotNull, "isNotNull");
var transformOrigin = /* @__PURE__ */ __name20((options2) => ({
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
__name20(getSideAndAlignFromPlacement, "getSideAndAlignFromPlacement");
var Root22 = Popper, Anchor = PopperAnchor, Content = PopperContent, Arrow3 = PopperArrow;

// node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var React33 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-is-hydrated/dist/index.mjs
var React210 = __toESM(require("react"), 1), React32 = __toESM(require("react"), 1), __defProp22 = Object.defineProperty, __name21 = (target, value) => __defProp22(target, "name", { value, configurable: !0 }), _isHydrated = !1;
function useIsHydrated() {
  let [isHydrated, setIsHydrated] = React32.useState(_isHydrated);
  return React32.useEffect(() => {
    _isHydrated || (_isHydrated = !0, setIsHydrated(!0));
  }, []), isHydrated;
}
__name21(useIsHydrated, "useIsHydrated");
var useReactSyncExternalStore = React210[" useSyncExternalStore ".trim().toString()];
function subscribe() {
  return () => {
  };
}
__name21(subscribe, "subscribe");
function useIsHydratedModern() {
  return useReactSyncExternalStore(
    subscribe,
    () => !0,
    () => !1
  );
}
__name21(useIsHydratedModern, "useIsHydratedModern");
var useIsHydrated2 = typeof useReactSyncExternalStore == "function" ? useIsHydratedModern : useIsHydrated;

// node_modules/@radix-ui/react-roving-focus/dist/index.mjs
var import_jsx_runtime12 = require("react/jsx-runtime"), __defProp23 = Object.defineProperty, __name22 = (target, value) => __defProp23(target, "name", { value, configurable: !0 }), ENTRY_FOCUS = "rovingFocusGroup.onEntryFocus", EVENT_OPTIONS2 = { bubbles: !1, cancelable: !0 }, GROUP_NAME = "RovingFocusGroup", [Collection, useCollection, createCollectionScope] = createCollection(GROUP_NAME), [createRovingFocusGroupContext, createRovingFocusGroupScope] = createContextScope(
  GROUP_NAME,
  [createCollectionScope]
), [RovingFocusProvider, useRovingFocusContext] = createRovingFocusGroupContext(GROUP_NAME), RovingFocusGroup = /* @__PURE__ */ React33.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
    return /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Collection.Provider, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(Collection.Slot, { scope: props.__scopeRovingFocusGroup, children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(RovingFocusGroupImpl, { ...props, ref: forwardedRef }) }) });
  }, "RovingFocusGroup")
), RovingFocusGroupImpl = /* @__PURE__ */ React33.forwardRef(/* @__PURE__ */ __name22(function(props, forwardedRef) {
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
  } = props, ref = React33.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), direction = useDirection(dir), [currentTabStopId, setCurrentTabStopId] = useControllableState({
    prop: currentTabStopIdProp,
    defaultProp: defaultCurrentTabStopId ?? null,
    onChange: onCurrentTabStopIdChange,
    caller: GROUP_NAME
  }), [isTabbingBackOut, setIsTabbingBackOut] = React33.useState(!1), handleEntryFocus = useCallbackRef(onEntryFocus), getItems = useCollection(__scopeRovingFocusGroup), isClickFocusRef = React33.useRef(!1), [focusableItemsCount, setFocusableItemsCount] = React33.useState(0);
  return React33.useEffect(() => {
    let node = ref.current;
    if (node)
      return node.addEventListener(ENTRY_FOCUS, handleEntryFocus), () => node.removeEventListener(ENTRY_FOCUS, handleEntryFocus);
  }, [handleEntryFocus]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
    RovingFocusProvider,
    {
      scope: __scopeRovingFocusGroup,
      orientation,
      dir: direction,
      loop,
      currentTabStopId,
      onItemFocus: React33.useCallback(
        (tabStopId) => setCurrentTabStopId(tabStopId),
        [setCurrentTabStopId]
      ),
      onItemShiftTab: React33.useCallback(() => setIsTabbingBackOut(!0), []),
      onFocusableItemAdd: React33.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount + 1),
        []
      ),
      onFocusableItemRemove: React33.useCallback(
        () => setFocusableItemsCount((prevCount) => prevCount - 1),
        []
      ),
      children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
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
}, "RovingFocusGroupImpl")), ITEM_NAME = "RovingFocusGroupItem", RovingFocusGroupItem = /* @__PURE__ */ React33.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name22(function(props, forwardedRef) {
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
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), React33.useEffect(() => {
      if (!(isHydrated || !focusable))
        return onFocusableItemAdd(), () => onFocusableItemRemove();
    }, [isHydrated, focusable, onFocusableItemAdd, onFocusableItemRemove]), /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
      Collection.ItemSlot,
      {
        scope: __scopeRovingFocusGroup,
        id,
        focusable,
        active,
        children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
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
__name22(getDirectionAwareKey, "getDirectionAwareKey");
function getFocusIntent(event, orientation, dir) {
  let key = getDirectionAwareKey(event.key, dir);
  if (!(orientation === "vertical" && ["ArrowLeft", "ArrowRight"].includes(key)) && !(orientation === "horizontal" && ["ArrowUp", "ArrowDown"].includes(key)))
    return MAP_KEY_TO_FOCUS_INTENT[key];
}
__name22(getFocusIntent, "getFocusIntent");
function focusFirst2(candidates, preventScroll = !1) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus({ preventScroll }), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name22(focusFirst2, "focusFirst");
function wrapArray(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name22(wrapArray, "wrapArray");
var Root3 = RovingFocusGroup, Item = RovingFocusGroupItem;

// node_modules/@radix-ui/react-use-previous/dist/index.mjs
var React34 = __toESM(require("react"), 1), __defProp24 = Object.defineProperty, __name23 = (target, value) => __defProp24(target, "name", { value, configurable: !0 });
function usePrevious(value) {
  let ref = React34.useRef({ value, previous: value });
  return React34.useMemo(() => (ref.current.value !== value && (ref.current.previous = ref.current.value, ref.current.value = value), ref.current.previous), [value]);
}
__name23(usePrevious, "usePrevious");

// node_modules/@radix-ui/number/dist/index.mjs
var __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 });
function clamp2(value, [min2, max2]) {
  return Math.min(max2, Math.max(min2, value));
}
__name24(clamp2, "clamp");

// node_modules/@radix-ui/react-popover/dist/index.mjs
var dist_exports2 = {};
__export(dist_exports2, {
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
var React35 = __toESM(require("react"), 1);
var import_jsx_runtime13 = require("react/jsx-runtime"), __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 }), POPOVER_NAME = "Popover", [createPopoverContext, createPopoverScope] = createContextScope(POPOVER_NAME, [
  createPopperScope
]), usePopperScope = createPopperScope(), [PopoverProvider, usePopoverContext] = createPopoverContext(POPOVER_NAME), Popover = /* @__PURE__ */ __name25((props) => {
  let {
    __scopePopover,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !1
  } = props, popperScope = usePopperScope(__scopePopover), triggerRef = React35.useRef(null), [hasCustomAnchor, setHasCustomAnchor] = React35.useState(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: POPOVER_NAME
  });
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    PopoverProvider,
    {
      scope: __scopePopover,
      contentId: useId(),
      triggerRef,
      open,
      onOpenChange: setOpen,
      onOpenToggle: React35.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      hasCustomAnchor,
      onCustomAnchorAdd: React35.useCallback(() => setHasCustomAnchor(!0), []),
      onCustomAnchorRemove: React35.useCallback(() => setHasCustomAnchor(!1), []),
      modal,
      children
    }
  ) });
}, "Popover"), ANCHOR_NAME2 = "PopoverAnchor", PopoverAnchor = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...anchorProps } = props, context = usePopoverContext(ANCHOR_NAME2, __scopePopover), popperScope = usePopperScope(__scopePopover), { onCustomAnchorAdd, onCustomAnchorRemove } = context;
    return React35.useEffect(() => (onCustomAnchorAdd(), () => onCustomAnchorRemove()), [onCustomAnchorAdd, onCustomAnchorRemove]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "PopoverAnchor")
), TRIGGER_NAME = "PopoverTrigger", PopoverTrigger = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...triggerProps } = props, context = usePopoverContext(TRIGGER_NAME, __scopePopover), popperScope = usePopperScope(__scopePopover), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef), trigger = /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
    return context.hasCustomAnchor ? trigger : /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Anchor, { asChild: !0, ...popperScope, children: trigger });
  }, "PopoverTrigger")
), PORTAL_NAME = "PopoverPortal", [PortalProvider, usePortalContext] = createPopoverContext(PORTAL_NAME, {
  forceMount: void 0
}), PopoverPortal = /* @__PURE__ */ __name25((props) => {
  let { __scopePopover, forceMount, children, container } = props, context = usePopoverContext(PORTAL_NAME, __scopePopover);
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PortalProvider, { scope: __scopePopover, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "PopoverPortal"), CONTENT_NAME2 = "PopoverContent", PopoverContent = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME2, props.__scopePopover), { forceMount = portalContext.forceMount, ...contentProps } = props, context = usePopoverContext(CONTENT_NAME2, props.__scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PopoverContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PopoverContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "PopoverContent")
), Slot = createSlot("PopoverContent.RemoveScroll"), PopoverContentModal = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let context = usePopoverContext(CONTENT_NAME2, props.__scopePopover), contentRef = React35.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef), isRightClickOutsideRef = React35.useRef(!1);
    return React35.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Combination_default, { as: Slot, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), PopoverContentNonModal = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let context = usePopoverContext(CONTENT_NAME2, props.__scopePopover), hasInteractedOutsideRef = React35.useRef(!1), hasPointerDownOutsideRef = React35.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), PopoverContentImpl = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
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
    } = props, context = usePopoverContext(CONTENT_NAME2, __scopePopover), popperScope = usePopperScope(__scopePopover);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
            children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
              Content,
              {
                "data-state": getState(context.open),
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
), CLOSE_NAME = "PopoverClose", PopoverClose = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...closeProps } = props, context = usePopoverContext(CLOSE_NAME, __scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "PopoverClose")
), PopoverArrow = /* @__PURE__ */ React35.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...arrowProps } = props, popperScope = usePopperScope(__scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "PopoverArrow")
);
function getState(open) {
  return open ? "open" : "closed";
}
__name25(getState, "getState");
var Root23 = Popover, Anchor2 = PopoverAnchor, Trigger = PopoverTrigger, Portal3 = PopoverPortal, Content2 = PopoverContent, Close = PopoverClose, Arrow22 = PopoverArrow;

// node_modules/@radix-ui/react-select/dist/index.mjs
var dist_exports4 = {};
__export(dist_exports4, {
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
var React36 = __toESM(require("react"), 1), ReactDOM4 = __toESM(require("react-dom"), 1);
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp27 = Object.defineProperty, __name26 = (target, value) => __defProp27(target, "name", { value, configurable: !0 }), OPEN_KEYS = [" ", "Enter", "ArrowUp", "ArrowDown"], SELECTION_KEYS = [" ", "Enter"], SELECT_NAME = "Select", [Collection2, useCollection2, createCollectionScope2] = createCollection(SELECT_NAME), [createSelectContext, createSelectScope] = createContextScope(SELECT_NAME, [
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
  } = props, popperScope = usePopperScope2(__scopeSelect), [trigger, setTrigger] = React36.useState(null), [valueNode, setValueNode] = React36.useState(null), [valueNodeHasChildren, setValueNodeHasChildren] = React36.useState(!1), direction = useDirection(dir), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: SELECT_NAME
  }), [value, setValue] = useControllableState({
    prop: valueProp,
    defaultProp: defaultValue,
    onChange: onValueChange,
    caller: SELECT_NAME
  }), triggerPointerDownPosRef = React36.useRef(null), initialValueRef = React36.useRef(value);
  React36.useEffect(() => {
    let associatedForm = form ? trigger?.ownerDocument.getElementById(form) : trigger?.form;
    if (associatedForm instanceof HTMLFormElement) {
      let reset = /* @__PURE__ */ __name26(() => setValue(initialValueRef.current), "reset");
      return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
    }
  }, [form, trigger, setValue]);
  let isFormControl = trigger ? !!form || !!trigger.closest("form") : !0, [nativeOptionsSet, setNativeOptionsSet] = React36.useState(/* @__PURE__ */ new Set()), contentId = useId(), nativeSelectKey = Array.from(nativeOptionsSet).map((option) => option.props.value).join(";"), handleNativeOptionAdd = React36.useCallback((option) => {
    setNativeOptionsSet((prev) => new Set(prev).add(option));
  }, []), handleNativeOptionRemove = React36.useCallback((option) => {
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
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root22, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SelectProviderImpl, { scope: __scopeSelect, ...context, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Provider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    SelectNativeOptionsProvider,
    {
      scope: __scopeSelect,
      onNativeOptionAdd: handleNativeOptionAdd,
      onNativeOptionRemove: handleNativeOptionRemove,
      children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(context) : children
    }
  ) }) }) });
}
__name26(SelectProvider, "SelectProvider");
var Select = /* @__PURE__ */ __name26((props) => {
  let { __scopeSelect, children, ...providerProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    SelectProvider,
    {
      __scopeSelect,
      ...providerProps,
      internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(import_jsx_runtime14.Fragment, { children: [
        children,
        isFormControl ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          SelectBubbleInput,
          {
            __scopeSelect
          }
        ) : null
      ] })
    }
  );
}, "Select"), TRIGGER_NAME2 = "SelectTrigger", SelectTrigger = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, disabled = !1, ...triggerProps } = props, popperScope = usePopperScope2(__scopeSelect), context = useSelectContext(TRIGGER_NAME2, __scopeSelect), isDisabled = context.disabled || disabled, composedRefs = useComposedRefs(forwardedRef, context.onTriggerChange), getItems = useCollection2(__scopeSelect), pointerTypeRef = React36.useRef("touch"), [searchRef, handleTypeaheadSearch, resetTypeahead] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.value === context.value), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem !== void 0 && context.onValueChange(nextItem.value);
    }), handleOpen = /* @__PURE__ */ __name26((pointerEvent) => {
      isDisabled || (context.onOpenChange(!0), resetTypeahead()), pointerEvent && (context.triggerPointerDownPosRef.current = {
        x: Math.round(pointerEvent.pageX),
        y: Math.round(pointerEvent.pageY)
      });
    }, "handleOpen");
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor, { asChild: !0, ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), VALUE_NAME = "SelectValue", SelectValue = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, className, style, children, placeholder = "", ...valueProps } = props, context = useSelectContext(VALUE_NAME, __scopeSelect), { onValueNodeHasChildrenChange } = context, hasChildren = children !== void 0, composedRefs = useComposedRefs(forwardedRef, context.onValueNodeChange);
    useLayoutEffect2(() => {
      onValueNodeHasChildrenChange(hasChildren);
    }, [onValueNodeHasChildrenChange, hasChildren]);
    let showPlaceholder = shouldShowPlaceholder(context.value);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      Primitive.span,
      {
        ...valueProps,
        asChild: showPlaceholder ? !1 : valueProps.asChild,
        ref: composedRefs,
        style: { pointerEvents: "none" },
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(React36.Fragment, { children: showPlaceholder ? placeholder : children }, showPlaceholder ? "placeholder" : "value")
      }
    );
  }, "SelectValue")
), SelectIcon = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, children, ...iconProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.span, { "aria-hidden": !0, ...iconProps, ref: forwardedRef, children: children || "\u25BC" });
  }, "SelectIcon")
), PORTAL_NAME2 = "SelectPortal", [PortalProvider2, usePortalContext2] = createSelectContext(PORTAL_NAME2, {
  forceMount: void 0
}), SelectPortal = /* @__PURE__ */ __name26((props) => {
  let { __scopeSelect, forceMount, ...portalProps } = props;
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(PortalProvider2, { scope: props.__scopeSelect, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal, { asChild: !0, ...portalProps }) });
}, "SelectPortal"), CONTENT_NAME3 = "SelectContent", SelectContent = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME3, props.__scopeSelect), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useSelectContext(CONTENT_NAME3, props.__scopeSelect), [fragment, setFragment] = React36.useState();
    return useLayoutEffect2(() => {
      setFragment(new DocumentFragment());
    }, []), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Presence, { present: forceMount || context.open, children: ({ present }) => present ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SelectContentImpl, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SelectContentFragment, { ...contentProps, fragment }) });
  }, "SelectContent")
), SelectContentFragment = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let { __scopeSelect, children, fragment } = props;
  return fragment ? ReactDOM4.createPortal(
    /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SelectContentProvider, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("div", { ref: forwardedRef, children }) }) }),
    fragment
  ) : null;
}, "SelectContentFragment")), CONTENT_MARGIN = 10, [SelectContentProvider, useSelectContentContext] = createSelectContext(CONTENT_NAME3), Slot2 = createSlot("SelectContent.RemoveScroll"), SelectContentImpl = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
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
    } = props, context = useSelectContext(CONTENT_NAME3, __scopeSelect), [content, setContent] = React36.useState(null), [viewport, setViewport] = React36.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), [selectedItem, setSelectedItem] = React36.useState(null), [selectedItemText, setSelectedItemText] = React36.useState(
      null
    ), getItems = useCollection2(__scopeSelect), [isPositioned, setIsPositioned] = React36.useState(!1), firstValidItemFoundRef = React36.useRef(!1);
    React36.useEffect(() => {
      if (content) return hideOthers(content);
    }, [content]), useFocusGuards();
    let focusFirst3 = React36.useCallback(
      (candidates) => {
        let [firstItem, ...restItems] = getItems().map((item) => item.ref.current), [lastItem] = restItems.slice(-1), PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
        for (let candidate of candidates)
          if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate?.scrollIntoView({ block: "nearest" }), candidate === firstItem && viewport && (viewport.scrollTop = 0), candidate === lastItem && viewport && (viewport.scrollTop = viewport.scrollHeight), candidate?.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
      },
      [getItems, viewport]
    ), focusSelectedItem = React36.useCallback(
      () => focusFirst3([selectedItem, content]),
      [focusFirst3, selectedItem, content]
    );
    React36.useEffect(() => {
      isPositioned && focusSelectedItem();
    }, [isPositioned, focusSelectedItem]);
    let { onOpenChange, triggerPointerDownPosRef } = context;
    React36.useEffect(() => {
      if (content) {
        let pointerMoveDelta = { x: 0, y: 0 }, handlePointerMove = /* @__PURE__ */ __name26((event) => {
          pointerMoveDelta = {
            x: Math.abs(Math.round(event.pageX) - (triggerPointerDownPosRef.current?.x ?? 0)),
            y: Math.abs(Math.round(event.pageY) - (triggerPointerDownPosRef.current?.y ?? 0))
          };
        }, "handlePointerMove"), handlePointerUp = /* @__PURE__ */ __name26((event) => {
          pointerMoveDelta.x <= 10 && pointerMoveDelta.y <= 10 ? event.preventDefault() : event.composedPath().includes(content) || onOpenChange(!1), document.removeEventListener("pointermove", handlePointerMove), triggerPointerDownPosRef.current = null;
        }, "handlePointerUp");
        return triggerPointerDownPosRef.current !== null && (document.addEventListener("pointermove", handlePointerMove), document.addEventListener("pointerup", handlePointerUp, { capture: !0, once: !0 })), () => {
          document.removeEventListener("pointermove", handlePointerMove), document.removeEventListener("pointerup", handlePointerUp, { capture: !0 });
        };
      }
    }, [content, onOpenChange, triggerPointerDownPosRef]), React36.useEffect(() => {
      let close = /* @__PURE__ */ __name26(() => onOpenChange(!1), "close");
      return window.addEventListener("blur", close), window.addEventListener("resize", close), () => {
        window.removeEventListener("blur", close), window.removeEventListener("resize", close);
      };
    }, [onOpenChange]);
    let [searchRef, handleTypeaheadSearch] = useTypeaheadSearch((search) => {
      let enabledItems = getItems().filter((item) => !item.disabled), currentItem = enabledItems.find((item) => item.ref.current === document.activeElement), nextItem = findNextItem(enabledItems, search, currentItem);
      nextItem && setTimeout(() => nextItem.ref.current?.focus());
    }), itemRefCallback = React36.useCallback(
      (node, value, disabled) => {
        let isFirstValidItem = !firstValidItemFoundRef.current && !disabled;
        (context.value !== void 0 && context.value === value || isFirstValidItem) && (setSelectedItem(node), isFirstValidItem && (firstValidItemFoundRef.current = !0));
      },
      [context.value]
    ), handleItemLeave = React36.useCallback(() => content?.focus(), [content]), itemTextRefCallback = React36.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Combination_default, { as: Slot2, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
            children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents: !0,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside: (event) => event.preventDefault(),
                onDismiss: () => context.onOpenChange(!1),
                children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), SelectItemAlignedPosition = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let { __scopeSelect, onPlaced, ...popperProps } = props, context = useSelectContext(CONTENT_NAME3, __scopeSelect), contentContext = useSelectContentContext(CONTENT_NAME3, __scopeSelect), [contentWrapper, setContentWrapper] = React36.useState(null), [content, setContent] = React36.useState(null), composedRefs = useComposedRefs(forwardedRef, setContent), getItems = useCollection2(__scopeSelect), shouldExpandOnScrollRef = React36.useRef(!1), shouldRepositionRef = React36.useRef(!0), { viewport, selectedItem, selectedItemText, focusSelectedItem } = contentContext, position = React36.useCallback(() => {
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
  let [contentZIndex, setContentZIndex] = React36.useState();
  useLayoutEffect2(() => {
    content && setContentZIndex(window.getComputedStyle(content).zIndex);
  }, [content]);
  let handleScrollButtonChange = React36.useCallback(
    (node) => {
      node && shouldRepositionRef.current === !0 && (position(), focusSelectedItem?.(), shouldRepositionRef.current = !1);
    },
    [position, focusSelectedItem]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    SelectViewportProvider,
    {
      scope: __scopeSelect,
      contentWrapper,
      shouldExpandOnScrollRef,
      onScrollButtonChange: handleScrollButtonChange,
      children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
        "div",
        {
          ref: setContentWrapper,
          style: {
            display: "flex",
            flexDirection: "column",
            position: "fixed",
            zIndex: contentZIndex
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "SelectItemAlignedPosition")), SelectPopperPosition = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let {
    __scopeSelect,
    align = "start",
    collisionPadding = CONTENT_MARGIN,
    ...popperProps
  } = props, popperScope = usePopperScope2(__scopeSelect);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "SelectPopperPosition")), [SelectViewportProvider, useSelectViewportContext] = createSelectContext(CONTENT_NAME3, {}), VIEWPORT_NAME = "SelectViewport", SelectViewport = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, nonce, ...viewportProps } = props, contentContext = useSelectContentContext(VIEWPORT_NAME, __scopeSelect), viewportContext = useSelectViewportContext(VIEWPORT_NAME, __scopeSelect), composedRefs = useComposedRefs(forwardedRef, contentContext.onViewportChange), prevScrollTopRef = React36.useRef(0);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(import_jsx_runtime14.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
        "style",
        {
          dangerouslySetInnerHTML: {
            __html: "[data-radix-select-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-select-viewport]::-webkit-scrollbar{display:none}"
          },
          nonce
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Collection2.Slot, { scope: __scopeSelect, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), GROUP_NAME2 = "SelectGroup", [SelectGroupContextProvider, useSelectGroupContext] = createSelectContext(GROUP_NAME2), SelectGroup = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, ...groupProps } = props, groupId = useId();
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SelectGroupContextProvider, { scope: __scopeSelect, id: groupId, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { role: "group", "aria-labelledby": groupId, ...groupProps, ref: forwardedRef }) });
  }, "SelectGroup")
), LABEL_NAME = "SelectLabel", SelectLabel = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, ...labelProps } = props, groupContext = useSelectGroupContext(LABEL_NAME, __scopeSelect);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { id: groupContext.id, ...labelProps, ref: forwardedRef });
  }, "SelectLabel")
), ITEM_NAME2 = "SelectItem", [SelectItemContextProvider, useSelectItemContext] = createSelectContext(ITEM_NAME2), SelectItem = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let {
      __scopeSelect,
      value,
      disabled = !1,
      textValue: textValueProp,
      ...itemProps
    } = props, context = useSelectContext(ITEM_NAME2, __scopeSelect), contentContext = useSelectContentContext(ITEM_NAME2, __scopeSelect), isSelected = context.value === value, [textValue, setTextValue] = React36.useState(textValueProp ?? ""), [isFocused, setIsFocused] = React36.useState(!1), handleItemRefCallback = useCallbackRef(
      (node) => contentContext.itemRefCallback?.(node, value, disabled)
    ), composedRefs = useComposedRefs(forwardedRef, handleItemRefCallback), textId = useId(), pointerTypeRef = React36.useRef("touch"), handleSelect = /* @__PURE__ */ __name26(() => {
      disabled || (context.onValueChange(value), context.onOpenChange(!1));
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
      SelectItemContextProvider,
      {
        scope: __scopeSelect,
        value,
        disabled,
        textId,
        isSelected,
        onItemTextChange: React36.useCallback((node) => {
          setTextValue((prevTextValue) => prevTextValue || (node?.textContent ?? "").trim());
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          Collection2.ItemSlot,
          {
            scope: __scopeSelect,
            value,
            disabled,
            textValue,
            children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), ITEM_TEXT_NAME = "SelectItemText", SelectItemText = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, className, style, ...itemTextProps } = props, context = useSelectContext(ITEM_TEXT_NAME, __scopeSelect), contentContext = useSelectContentContext(ITEM_TEXT_NAME, __scopeSelect), itemContext = useSelectItemContext(ITEM_TEXT_NAME, __scopeSelect), nativeOptionsContext = useSelectNativeOptionsContext(ITEM_TEXT_NAME, __scopeSelect), [itemTextNode, setItemTextNode] = React36.useState(null), handleItemTextRefCallback = useCallbackRef(
      (node) => contentContext.itemTextRefCallback?.(node, itemContext.value, itemContext.disabled)
    ), composedRefs = useComposedRefs(
      forwardedRef,
      setItemTextNode,
      itemContext.onItemTextChange,
      handleItemTextRefCallback
    ), textContent = itemTextNode?.textContent, nativeOption = React36.useMemo(
      () => /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("option", { value: itemContext.value, disabled: itemContext.disabled, children: textContent }, itemContext.value),
      [itemContext.disabled, itemContext.value, textContent]
    ), { onNativeOptionAdd, onNativeOptionRemove } = nativeOptionsContext;
    return useLayoutEffect2(() => (onNativeOptionAdd(nativeOption), () => onNativeOptionRemove(nativeOption)), [onNativeOptionAdd, onNativeOptionRemove, nativeOption]), /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(import_jsx_runtime14.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.span, { id: itemContext.textId, ...itemTextProps, ref: composedRefs }),
      itemContext.isSelected && context.valueNode && !context.valueNodeHasChildren && !shouldShowPlaceholder(context.value) ? ReactDOM4.createPortal(itemTextProps.children, context.valueNode) : null
    ] });
  }, "SelectItemText")
), ITEM_INDICATOR_NAME = "SelectItemIndicator", SelectItemIndicator = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, ...itemIndicatorProps } = props;
    return useSelectItemContext(ITEM_INDICATOR_NAME, __scopeSelect).isSelected ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.span, { "aria-hidden": !0, ...itemIndicatorProps, ref: forwardedRef }) : null;
  }, "SelectItemIndicator")
), SCROLL_UP_BUTTON_NAME = "SelectScrollUpButton", SelectScrollUpButton = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_UP_BUTTON_NAME, props.__scopeSelect), [canScrollUp, setCanScrollUp] = React36.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let canScrollUp2 = viewport.scrollTop > 0;
        setCanScrollUp(canScrollUp2);
      };
      var handleScroll2 = handleScroll22;
      __name26(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollUp ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "SelectScrollUpButton")), SCROLL_DOWN_BUTTON_NAME = "SelectScrollDownButton", SelectScrollDownButton = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let contentContext = useSelectContentContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), viewportContext = useSelectViewportContext(SCROLL_DOWN_BUTTON_NAME, props.__scopeSelect), [canScrollDown, setCanScrollDown] = React36.useState(!1), composedRefs = useComposedRefs(forwardedRef, viewportContext.onScrollButtonChange);
  return useLayoutEffect2(() => {
    if (contentContext.viewport && contentContext.isPositioned) {
      let handleScroll22 = function() {
        let maxScroll = viewport.scrollHeight - viewport.clientHeight, canScrollDown2 = Math.ceil(viewport.scrollTop) < maxScroll;
        setCanScrollDown(canScrollDown2);
      };
      var handleScroll2 = handleScroll22;
      __name26(handleScroll22, "handleScroll");
      let viewport = contentContext.viewport;
      return handleScroll22(), viewport.addEventListener("scroll", handleScroll22), () => viewport.removeEventListener("scroll", handleScroll22);
    }
  }, [contentContext.viewport, contentContext.isPositioned]), canScrollDown ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "SelectScrollDownButton")), SelectScrollButtonImpl = /* @__PURE__ */ React36.forwardRef(/* @__PURE__ */ __name26(function(props, forwardedRef) {
  let { __scopeSelect, onAutoScroll, ...scrollIndicatorProps } = props, contentContext = useSelectContentContext("SelectScrollButton", __scopeSelect), autoScrollTimerRef = React36.useRef(null), getItems = useCollection2(__scopeSelect), clearAutoScrollTimer = React36.useCallback(() => {
    autoScrollTimerRef.current !== null && (window.clearInterval(autoScrollTimerRef.current), autoScrollTimerRef.current = null);
  }, []);
  return React36.useEffect(() => () => clearAutoScrollTimer(), [clearAutoScrollTimer]), useLayoutEffect2(() => {
    getItems().find((item) => item.ref.current === document.activeElement)?.ref.current?.scrollIntoView({ block: "nearest" });
  }, [getItems]), /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "SelectScrollButtonImpl")), SelectSeparator = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Primitive.div, { "aria-hidden": !0, ...separatorProps, ref: forwardedRef });
  }, "SelectSeparator")
), ARROW_NAME2 = "SelectArrow", SelectArrow = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSelect, ...arrowProps } = props, popperScope = usePopperScope2(__scopeSelect);
    return useSelectContentContext(ARROW_NAME2, __scopeSelect).position === "popper" ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef }) : null;
  }, "SelectArrow")
), BUBBLE_INPUT_NAME = "SelectBubbleInput", SelectBubbleInput = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function({ __scopeSelect, ...props }, forwardedRef) {
    let context = useSelectContext(BUBBLE_INPUT_NAME, __scopeSelect), { value, onValueChange, required, disabled, name, autoComplete, form } = context, { nativeOptions, nativeSelectKey } = context, ref = React36.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), selectValue = value ?? "", prevValue = usePrevious(selectValue), hasEmptyValueOption = Array.from(nativeOptions).some(
      (option) => (option.props.value ?? "") === ""
    );
    return React36.useEffect(() => {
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
    }, [prevValue, selectValue]), /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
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
          shouldShowPlaceholder(value) && !hasEmptyValueOption ? /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("option", { value: "" }) : null,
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
__name26(isFunction2, "isFunction");
function shouldShowPlaceholder(value) {
  return value === "" || value === void 0;
}
__name26(shouldShowPlaceholder, "shouldShowPlaceholder");
function useTypeaheadSearch(onSearchChange) {
  let handleSearchChange = useCallbackRef(onSearchChange), searchRef = React36.useRef(""), timerRef = React36.useRef(0), handleTypeaheadSearch = React36.useCallback(
    (key) => {
      let search = searchRef.current + key;
      handleSearchChange(search), (/* @__PURE__ */ __name26((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search);
    },
    [handleSearchChange]
  ), resetTypeahead = React36.useCallback(() => {
    searchRef.current = "", window.clearTimeout(timerRef.current);
  }, []);
  return React36.useEffect(() => () => window.clearTimeout(timerRef.current), []), [searchRef, handleTypeaheadSearch, resetTypeahead];
}
__name26(useTypeaheadSearch, "useTypeaheadSearch");
function findNextItem(items, search, currentItem) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentItemIndex = currentItem ? items.indexOf(currentItem) : -1, wrappedItems = wrapArray2(items, Math.max(currentItemIndex, 0));
  normalizedSearch.length === 1 && (wrappedItems = wrappedItems.filter((v) => v !== currentItem));
  let nextItem = wrappedItems.find(
    (item) => item.textValue.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextItem !== currentItem ? nextItem : void 0;
}
__name26(findNextItem, "findNextItem");
function wrapArray2(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name26(wrapArray2, "wrapArray");

// node_modules/@radix-ui/react-switch/dist/index.mjs
var dist_exports5 = {};
__export(dist_exports5, {
  Root: () => Switch,
  Switch: () => Switch,
  SwitchThumb: () => SwitchThumb,
  Thumb: () => SwitchThumb,
  createSwitchScope: () => createSwitchScope,
  unstable_BubbleInput: () => SwitchBubbleInput,
  unstable_Provider: () => SwitchProvider,
  unstable_SwitchBubbleInput: () => SwitchBubbleInput,
  unstable_SwitchProvider: () => SwitchProvider,
  unstable_SwitchTrigger: () => SwitchTrigger,
  unstable_Trigger: () => SwitchTrigger
});
var React37 = __toESM(require("react"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime"), __defProp28 = Object.defineProperty, __name27 = (target, value) => __defProp28(target, "name", { value, configurable: !0 }), SWITCH_NAME = "Switch", [createSwitchContext, createSwitchScope] = createContextScope(SWITCH_NAME), [SwitchProviderImpl, useSwitchContext] = createSwitchContext(SWITCH_NAME);
function SwitchProvider(props) {
  let {
    __scopeSwitch,
    checked: checkedProp,
    children,
    defaultChecked,
    disabled,
    form,
    name,
    onCheckedChange,
    required,
    value = "on",
    // @ts-expect-error
    internal_do_not_use_render
  } = props, [checked, setChecked] = useControllableState({
    prop: checkedProp,
    defaultProp: defaultChecked ?? !1,
    onChange: onCheckedChange,
    caller: SWITCH_NAME
  }), [control, setControl] = React37.useState(null), [bubbleInput, setBubbleInput] = React37.useState(null), hasConsumerStoppedPropagationRef = React37.useRef(!1), [userInteractionCount, onUserInteraction] = React37.useReducer(
    (count3) => count3 + 1,
    0
  ), isFormControl = control ? !!form || !!control.closest("form") : (
    // We set this to true by default so that events bubble to forms without JS (SSR)
    !0
  ), context = {
    checked,
    setChecked,
    disabled,
    control,
    setControl,
    name,
    form,
    value,
    hasConsumerStoppedPropagationRef,
    userInteractionCount,
    onUserInteraction,
    required,
    defaultChecked,
    isFormControl,
    bubbleInput,
    setBubbleInput
  };
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(SwitchProviderImpl, { scope: __scopeSwitch, ...context, children: isFunction3(internal_do_not_use_render) ? internal_do_not_use_render(context) : children });
}
__name27(SwitchProvider, "SwitchProvider");
var TRIGGER_NAME3 = "SwitchTrigger", SwitchTrigger = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function({ __scopeSwitch, onClick, ...switchProps }, forwardedRef) {
    let {
      control,
      form,
      value,
      disabled,
      checked,
      required,
      setControl,
      setChecked,
      hasConsumerStoppedPropagationRef,
      onUserInteraction,
      isFormControl,
      bubbleInput
    } = useSwitchContext(TRIGGER_NAME3, __scopeSwitch), composedRefs = useComposedRefs(forwardedRef, setControl), initialCheckedStateRef = React37.useRef(checked);
    return React37.useEffect(() => {
      let associatedForm = form ? control?.ownerDocument.getElementById(form) : control?.form;
      if (associatedForm instanceof HTMLFormElement) {
        let reset = /* @__PURE__ */ __name27(() => setChecked(initialCheckedStateRef.current), "reset");
        return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
      }
    }, [control, form, setChecked]), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.button,
      {
        type: "button",
        role: "switch",
        "aria-checked": checked,
        "aria-required": required,
        "data-state": getState2(checked),
        "data-disabled": disabled ? "" : void 0,
        disabled,
        value,
        ...switchProps,
        ref: composedRefs,
        onClick: composeEventHandlers(onClick, (event) => {
          onUserInteraction(), setChecked((prevChecked) => !prevChecked), bubbleInput && isFormControl && (hasConsumerStoppedPropagationRef.current = event.isPropagationStopped(), hasConsumerStoppedPropagationRef.current || event.stopPropagation());
        })
      }
    );
  }, "SwitchTrigger")
), Switch = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let {
      __scopeSwitch,
      name,
      checked,
      defaultChecked,
      required,
      disabled,
      value,
      onCheckedChange,
      form,
      ...switchProps
    } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      SwitchProvider,
      {
        __scopeSwitch,
        checked,
        defaultChecked,
        disabled,
        required,
        onCheckedChange,
        name,
        form,
        value,
        internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(import_jsx_runtime15.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            SwitchTrigger,
            {
              ...switchProps,
              ref: forwardedRef,
              __scopeSwitch
            }
          ),
          isFormControl && /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
            SwitchBubbleInput,
            {
              __scopeSwitch
            }
          )
        ] })
      }
    );
  }, "Switch")
), THUMB_NAME = "SwitchThumb", SwitchThumb = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name27(function(props, forwardedRef) {
    let { __scopeSwitch, ...thumbProps } = props, context = useSwitchContext(THUMB_NAME, __scopeSwitch);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.span,
      {
        "data-state": getState2(context.checked),
        "data-disabled": context.disabled ? "" : void 0,
        ...thumbProps,
        ref: forwardedRef
      }
    );
  }, "SwitchThumb")
), BUBBLE_INPUT_NAME2 = "SwitchBubbleInput", SwitchBubbleInput = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name27(function({ __scopeSwitch, onClick, ...props }, forwardedRef) {
    let {
      control,
      hasConsumerStoppedPropagationRef,
      userInteractionCount,
      checked,
      defaultChecked,
      required,
      disabled,
      name,
      value,
      form,
      bubbleInput,
      setBubbleInput
    } = useSwitchContext(BUBBLE_INPUT_NAME2, __scopeSwitch), composedRefs = useComposedRefs(forwardedRef, setBubbleInput), controlSize = useSize(control), shouldStopClickPropagationRef = React37.useRef(!1), prevCheckedRef = React37.useRef(checked), prevUserInteractionCountRef = React37.useRef(userInteractionCount);
    React37.useEffect(() => {
      let input = bubbleInput;
      if (!input) return;
      let inputProto = window.HTMLInputElement.prototype, setChecked = Object.getOwnPropertyDescriptor(
        inputProto,
        "checked"
      ).set, isUserInteraction = userInteractionCount !== prevUserInteractionCountRef.current;
      prevUserInteractionCountRef.current = userInteractionCount;
      let checkedChanged = prevCheckedRef.current !== checked;
      prevCheckedRef.current = checked;
      let bubbles = !(isUserInteraction && hasConsumerStoppedPropagationRef.current);
      if (checkedChanged && setChecked) {
        shouldStopClickPropagationRef.current = !isUserInteraction;
        let event = new Event("click", { bubbles });
        setChecked.call(input, checked), input.dispatchEvent(event), shouldStopClickPropagationRef.current = !1;
      }
    }, [bubbleInput, checked, hasConsumerStoppedPropagationRef, userInteractionCount]);
    let defaultCheckedRef = React37.useRef(checked);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      Primitive.input,
      {
        type: "checkbox",
        "aria-hidden": !0,
        defaultChecked: defaultChecked ?? defaultCheckedRef.current,
        required,
        disabled,
        name,
        value,
        form,
        ...props,
        tabIndex: -1,
        ref: composedRefs,
        onClick: composeEventHandlers(onClick, (event) => {
          shouldStopClickPropagationRef.current && event.stopPropagation();
        }),
        style: {
          ...props.style,
          ...controlSize,
          position: "absolute",
          pointerEvents: "none",
          opacity: 0,
          margin: 0,
          // We transform because the input is absolutely positioned but we have
          // rendered it **after** the button. This pulls it back to sit on top
          // of the button.
          transform: "translateX(-100%)"
        }
      }
    );
  }, "SwitchBubbleInput")
);
function isFunction3(value) {
  return typeof value == "function";
}
__name27(isFunction3, "isFunction");
function getState2(checked) {
  return checked ? "checked" : "unchecked";
}
__name27(getState2, "getState");

// node_modules/@radix-ui/react-tabs/dist/index.mjs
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
), CONTENT_NAME4 = "TabsContent", TabsContent = /* @__PURE__ */ React38.forwardRef(
  /* @__PURE__ */ __name28(function(props, forwardedRef) {
    let { __scopeTabs, value, forceMount, children, ...contentProps } = props, context = useTabsContext(CONTENT_NAME4, __scopeTabs), triggerId = makeTriggerId(context.baseId, value), contentId = makeContentId(context.baseId, value), isSelected = value === context.value, isMountAnimationPreventedRef = React38.useRef(isSelected);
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

// node_modules/@radix-ui/react-tooltip/dist/index.mjs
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
), PORTAL_NAME3 = "TooltipPortal", [PortalProvider3, usePortalContext3] = createTooltipContext(PORTAL_NAME3, {
  forceMount: void 0
}), TooltipPortal = /* @__PURE__ */ __name29((props) => {
  let { __scopeTooltip, forceMount, children, container } = props, context = useTooltipContext(PORTAL_NAME3, __scopeTooltip);
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(PortalProvider3, { scope: __scopeTooltip, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "TooltipPortal"), CONTENT_NAME5 = "TooltipContent", TooltipContent = /* @__PURE__ */ React39.forwardRef(
  /* @__PURE__ */ __name29(function(props, forwardedRef) {
    let portalContext = usePortalContext3(CONTENT_NAME5, props.__scopeTooltip), { forceMount = portalContext.forceMount, side = "top", ...contentProps } = props, context = useTooltipContext(CONTENT_NAME5, props.__scopeTooltip);
    return /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(Presence, { present: forceMount || context.open, children: context.disableHoverableContent ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TooltipContentImpl, { side, ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(TooltipContentHoverable, { side, ...contentProps, ref: forwardedRef }) });
  }, "TooltipContent")
), TooltipContentHoverable = /* @__PURE__ */ React39.forwardRef(/* @__PURE__ */ __name29(function(props, forwardedRef) {
  let context = useTooltipContext(CONTENT_NAME5, props.__scopeTooltip), providerContext = useTooltipProviderContext(CONTENT_NAME5, props.__scopeTooltip), ref = React39.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [pointerGraceArea, setPointerGraceArea] = React39.useState(null), { trigger, onClose } = context, content = ref.current, { onPointerInTransitChange } = providerContext, handleRemoveGraceArea = React39.useCallback(() => {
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
    } = props, context = useTooltipContext(CONTENT_NAME5, __scopeTooltip), popperScope = usePopperScope3(__scopeTooltip), { onClose } = context;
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
var Provider = TooltipProvider, Root32 = Tooltip, Trigger3 = TooltipTrigger, Portal4 = TooltipPortal, Content22 = TooltipContent, Arrow23 = TooltipArrow;

// packages/dsh-win-aigc/dsh/ui/checklist.js
var React42 = __toESM(require("react"), 1);

// packages/dsh-win-aigc/dsh/ui/controls.js
var React41 = __toESM(require("react"), 1);

// packages/dsh-win-aigc/dsh/ui/icons.js
var React40 = __toESM(require("react"), 1);

// node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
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

// node_modules/@hugeicons/core-free-icons/dist/esm/Add01Icon.js
var Add01Icon = [
  ["path", { d: "M12.001 5.00003V19.002", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19.002 12.002L4.99998 12.002", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Alert02Icon.js
var Alert02Icon = [
  ["path", { d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 9V13", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/AlertCircleIcon.js
var AlertCircleIcon = [
  ["circle", { cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 8V12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12.125 15.75H12M12.25 15.75C12.25 15.8881 12.1381 16 12 16C11.8619 16 11.75 15.8881 11.75 15.75C11.75 15.6119 11.8619 15.5 12 15.5C12.1381 15.5 12.25 15.6119 12.25 15.75Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowDown01Icon.js
var ArrowDown01Icon = [
  ["path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowLeft01Icon.js
var ArrowLeft01Icon = [
  ["path", { d: "M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowRight01Icon.js
var ArrowRight01Icon = [
  ["path", { d: "M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Cancel01Icon.js
var Cancel01Icon = [
  ["path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/CheckmarkCircle02Icon.js
var CheckmarkCircle02Icon = [
  ["path", { d: "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 12.5L10.5 15L16 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Copy01Icon.js
var Copy01Icon = [
  ["path", { d: "M9 15C9 12.1716 9 10.7574 9.87868 9.87868C10.7574 9 12.1716 9 15 9L16 9C18.8284 9 20.2426 9 21.1213 9.87868C22 10.7574 22 12.1716 22 15V16C22 18.8284 22 20.2426 21.1213 21.1213C20.2426 22 18.8284 22 16 22H15C12.1716 22 10.7574 22 9.87868 21.1213C9 20.2426 9 18.8284 9 16L9 15Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M16.9999 9C16.9975 6.04291 16.9528 4.51121 16.092 3.46243C15.9258 3.25989 15.7401 3.07418 15.5376 2.90796C14.4312 2 12.7875 2 9.5 2C6.21252 2 4.56878 2 3.46243 2.90796C3.25989 3.07417 3.07418 3.25989 2.90796 3.46243C2 4.56878 2 6.21252 2 9.5C2 12.7875 2 14.4312 2.90796 15.5376C3.07417 15.7401 3.25989 15.9258 3.46243 16.092C4.51121 16.9528 6.04291 16.9975 9 16.9999", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Delete02Icon.js
var Delete02Icon = [
  ["path", { d: "M19.5 5.5L18.8803 15.5251C18.7219 18.0864 18.6428 19.3671 18.0008 20.2879C17.6833 20.7431 17.2747 21.1273 16.8007 21.416C15.8421 22 14.559 22 11.9927 22C9.42312 22 8.1383 22 7.17905 21.4149C6.7048 21.1257 6.296 20.7408 5.97868 20.2848C5.33688 19.3626 5.25945 18.0801 5.10461 15.5152L4.5 5.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3 5.5H21M16.0557 5.5L15.3731 4.09173C14.9196 3.15626 14.6928 2.68852 14.3017 2.39681C14.215 2.3321 14.1231 2.27454 14.027 2.2247C13.5939 2 13.0741 2 12.0345 2C10.9688 2 10.436 2 9.99568 2.23412C9.8981 2.28601 9.80498 2.3459 9.71729 2.41317C9.32164 2.7167 9.10063 3.20155 8.65861 4.17126L8.05292 5.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M9.5 16.5L9.5 10.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M14.5 16.5L14.5 10.5", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "3" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Film01Icon.js
var Film01Icon = [
  ["path", { d: "M2.5 12C2.5 7.52166 2.5 5.28249 3.89124 3.89124C5.28249 2.5 7.52166 2.5 12 2.5C16.4783 2.5 18.7175 2.5 20.1088 3.89124C21.5 5.28249 21.5 7.52166 21.5 12C21.5 16.4783 21.5 18.7175 20.1088 20.1088C18.7175 21.5 16.4783 21.5 12 21.5C7.52166 21.5 5.28249 21.5 3.89124 20.1088C2.5 18.7175 2.5 16.4783 2.5 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M2.5 7H21.5", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M2.5 17H21.5", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M12 17L12 7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M8 7L8 3M16 7L16 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M8 21L8 17M16 21L16 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "5" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/FolderOpenIcon.js
var FolderOpenIcon = [
  ["path", { d: "M2.5 20V8.87695C2.5 7.58945 2.5 6.9457 2.78533 6.47048C2.9541 6.18939 3.18939 5.9541 3.47048 5.78533C3.9457 5.5 4.59449 5.5 5.89206 5.5C6.52339 5.5 6.83906 5.5 7.12612 5.58819C7.31759 5.64702 7.49914 5.73428 7.66469 5.84705C7.91289 6.01611 8.10859 6.26074 8.5 6.75C8.89141 7.23926 9.08711 7.48389 9.33531 7.65295C9.50086 7.76572 9.68241 7.85298 9.87388 7.91181C10.1609 8 10.4742 8 11.1008 8H15C16.4045 8 17.1067 8 17.6111 8.33706C17.8295 8.48298 18.017 8.67048 18.1629 8.88886C18.5 9.39331 18.5 10.0955 18.5 11.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M4.42028 14.0144L3.63368 16.0144C2.65618 18.4998 2.16743 19.7425 2.7524 20.6213C3.33737 21.5 4.65337 21.5 7.28537 21.5H15.1903C16.4249 21.5 17.0422 21.5 17.5295 21.1795C18.0169 20.859 18.2702 20.2865 18.7769 19.1415L19.6618 17.1415C20.7866 14.5992 21.349 13.3281 20.7679 12.4141C20.1868 11.5 18.8163 11.5 16.0752 11.5H8.07196C6.78232 11.5 6.1375 11.5 5.63811 11.8439C5.13872 12.1877 4.89924 12.7966 4.42028 14.0144Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M11.5 4.51456C12.4151 3.28409 13.6662 2.55594 15.5125 2.50161C16.1155 2.48386 16.7152 2.61395 17.2682 2.85544C18.5748 3.42601 19.4185 4.15644 20 5.5L21.5 3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Image02Icon.js
var Image02Icon = [
  ["path", { d: "M3 16L7.46967 11.5303C7.80923 11.1908 8.26978 11 8.75 11C9.23022 11 9.69077 11.1908 10.0303 11.5303L14 15.5M15.5 17L14 15.5M21 16L18.5303 13.5303C18.1908 13.1908 17.7302 13 17.25 13C16.7698 13 16.3092 13.1908 15.9697 13.5303L14 15.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15.5 8C15.7761 8 16 7.77614 16 7.5C16 7.22386 15.7761 7 15.5 7M15.5 8C15.2239 8 15 7.77614 15 7.5C15 7.22386 15.2239 7 15.5 7M15.5 8V7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M3.69797 19.7472C2.5 18.3446 2.5 16.2297 2.5 12C2.5 7.77027 2.5 5.6554 3.69797 4.25276C3.86808 4.05358 4.05358 3.86808 4.25276 3.69797C5.6554 2.5 7.77027 2.5 12 2.5C16.2297 2.5 18.3446 2.5 19.7472 3.69797C19.9464 3.86808 20.1319 4.05358 20.302 4.25276C21.5 5.6554 21.5 7.77027 21.5 12C21.5 16.2297 21.5 18.3446 20.302 19.7472C20.1319 19.9464 19.9464 20.1319 19.7472 20.302C18.3446 21.5 16.2297 21.5 12 21.5C7.77027 21.5 5.6554 21.5 4.25276 20.302C4.05358 20.1319 3.86808 19.9464 3.69797 19.7472Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Loading03Icon.js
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

// node_modules/@hugeicons/core-free-icons/dist/esm/PauseIcon.js
var PauseIcon = [
  ["path", { d: "M4 7C4 5.58579 4 4.87868 4.43934 4.43934C4.87868 4 5.58579 4 7 4C8.41421 4 9.12132 4 9.56066 4.43934C10 4.87868 10 5.58579 10 7V17C10 18.4142 10 19.1213 9.56066 19.5607C9.12132 20 8.41421 20 7 20C5.58579 20 4.87868 20 4.43934 19.5607C4 19.1213 4 18.4142 4 17V7Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M14 7C14 5.58579 14 4.87868 14.4393 4.43934C14.8787 4 15.5858 4 17 4C18.4142 4 19.1213 4 19.5607 4.43934C20 4.87868 20 5.58579 20 7V17C20 18.4142 20 19.1213 19.5607 19.5607C19.1213 20 18.4142 20 17 20C15.5858 20 14.8787 20 14.4393 19.5607C14 19.1213 14 18.4142 14 17V7Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/PlayIcon.js
var PlayIcon = [
  ["path", { d: "M18.8906 12.846C18.5371 14.189 16.8667 15.138 13.5257 17.0361C10.296 18.8709 8.6812 19.7884 7.37983 19.4196C6.8418 19.2671 6.35159 18.9776 5.95624 18.5787C5 17.6139 5 15.7426 5 12C5 8.2574 5 6.3861 5.95624 5.42132C6.35159 5.02245 6.8418 4.73288 7.37983 4.58042C8.6812 4.21165 10.296 5.12907 13.5257 6.96393C16.8667 8.86197 18.5371 9.811 18.8906 11.154C19.0365 11.7084 19.0365 12.2916 18.8906 12.846Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/RefreshIcon.js
var RefreshIcon = [
  ["path", { d: "M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/RotateClockwiseIcon.js
var RotateClockwiseIcon = [
  ["path", { d: "M4 2V5.13219C4 5.42605 4.36724 5.55908 4.55527 5.33333C6.3854 3.2875 9.04499 2 12.0051 2C17.5251 2 22 6.47715 22 12C22 15.9582 19.7015 19.3793 16.367 21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M11.7347 22.0001C12.2016 22.0001 12.6611 21.9688 13.1111 21.9084M2.26537 8.66675C2.15297 9.06394 2.06477 9.46536 2 9.86901M2.03457 13.5381C2.10487 13.9381 2.19644 14.3343 2.30852 14.7245M3.83292 17.9963C4.07124 18.3497 4.3296 18.69 4.6071 19.0147M7.42857 21.3607C7.78228 21.5632 8.15042 21.7464 8.53228 21.9084", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Search01Icon.js
var Search01Icon = [
  ["path", { d: "M17 17L21 21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/SlidersHorizontalIcon.js
var SlidersHorizontalIcon = [
  ["path", { d: "M3.99963 5.00055L9.99963 5.00031", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12.9996 5.00031L19.9996 5.00031", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M15.9996 9.00031L15.9996 15.0003", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M9.99963 2.00031L9.99963 8.00031", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "3" }],
  ["path", { d: "M11.9996 16.0003L11.9996 22.0003", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "4" }],
  ["path", { d: "M15.9996 12.0001L19.9996 12.0003", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "5" }],
  ["path", { d: "M3.99963 12.0005L12.9996 12.0003", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "6" }],
  ["path", { d: "M11.9996 19.0003L19.9996 19.0003", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "7" }],
  ["path", { d: "M3.99963 19.0005L8.99963 19.0003", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "8" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/SparklesIcon.js
var SparklesIcon = [
  ["path", { d: "M15 2L15.5387 4.39157C15.9957 6.42015 17.5798 8.00431 19.6084 8.46127L22 9L19.6084 9.53873C17.5798 9.99569 15.9957 11.5798 15.5387 13.6084L15 16L14.4613 13.6084C14.0043 11.5798 12.4202 9.99569 10.3916 9.53873L8 9L10.3916 8.46127C12.4201 8.00431 14.0043 6.42015 14.4613 4.39158L15 2Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M7 12L7.38481 13.7083C7.71121 15.1572 8.84275 16.2888 10.2917 16.6152L12 17L10.2917 17.3848C8.84275 17.7112 7.71121 18.8427 7.38481 20.2917L7 22L6.61519 20.2917C6.28879 18.8427 5.15725 17.7112 3.70827 17.3848L2 17L3.70827 16.6152C5.15725 16.2888 6.28879 15.1573 6.61519 13.7083L7 12Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Tick02Icon.js
var Tick02Icon = [
  ["path", { d: "M5 14L8.5 17.5L19 6.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Upload04Icon.js
var Upload04Icon = [
  ["path", { d: "M5.25 21H18.75C18.9822 21 19.0983 21 19.196 20.9904C20.1456 20.8968 20.8968 20.1456 20.9904 19.196C21 19.0983 21 18.9822 21 18.75C21 18.5178 21 18.4017 20.9904 18.304C20.8968 17.3544 20.1456 16.6032 19.196 16.5096C19.0983 16.5 18.9822 16.5 18.75 16.5H17.0607C16.8324 16.5 16.7182 16.5 16.6087 16.5121C16.2317 16.5538 15.8742 16.7018 15.5781 16.939C15.4921 17.0079 15.4114 17.0886 15.25 17.25C15.0886 17.4114 15.0079 17.4921 14.9219 17.561C14.6258 17.7982 14.2683 17.9462 13.8913 17.9879C13.7818 18 13.6676 18 13.4393 18H10.5607C10.3324 18 10.2182 18 10.1087 17.9879C9.73165 17.9462 9.37423 17.7982 9.07814 17.561C8.99213 17.4921 8.91142 17.4114 8.75 17.25C8.58858 17.0886 8.50787 17.0079 8.42186 16.939C8.12577 16.7018 7.76835 16.5538 7.3913 16.5121C7.28177 16.5 7.16763 16.5 6.93934 16.5H5.25C5.01783 16.5 4.90175 16.5 4.80397 16.5096C3.85441 16.6032 3.10315 17.3544 3.00963 18.304C3 18.4017 3 18.5178 3 18.75C3 18.9822 3 19.0983 3.00963 19.196C3.10315 20.1456 3.85441 20.8968 4.80397 20.9904C4.90175 21 5.01783 21 5.25 21Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M16.5 7.49996C16.5 7.49996 13.1858 3.00001 12 3C10.8141 2.99999 7.5 7.5 7.5 7.5M12 4V15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/VolumeHighIcon.js
var VolumeHighIcon = [
  ["path", { d: "M14 14.8135V9.18646C14 6.04126 14 4.46866 13.0747 4.0773C12.1494 3.68593 11.0603 4.79793 8.88232 7.02192C7.75439 8.17365 7.11085 8.42869 5.50604 8.42869C4.10257 8.42869 3.40084 8.42869 2.89675 8.77262C1.85035 9.48655 2.00852 10.882 2.00852 12C2.00852 13.118 1.85035 14.5134 2.89675 15.2274C3.40084 15.5713 4.10257 15.5713 5.50604 15.5713C7.11085 15.5713 7.75439 15.8264 8.88232 16.9781C11.0603 19.2021 12.1494 20.3141 13.0747 19.9227C14 19.5313 14 17.9587 14 14.8135Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M17 9C17.6254 9.81968 18 10.8634 18 12C18 13.1366 17.6254 14.1803 17 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M20 7C21.2508 8.36613 22 10.1057 22 12C22 13.8943 21.2508 15.6339 20 17", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/VolumeMute02Icon.js
var VolumeMute02Icon = [
  ["path", { d: "M14 14.8135V9.18646C14 6.04126 14 4.46866 13.0747 4.0773C12.1494 3.68593 11.0603 4.79793 8.88232 7.02192C7.75439 8.17365 7.11085 8.42869 5.50604 8.42869C4.10257 8.42869 3.40084 8.42869 2.89675 8.77262C1.85035 9.48655 2.00852 10.882 2.00852 12C2.00852 13.118 1.85035 14.5134 2.89675 15.2274C3.40084 15.5713 4.10257 15.5713 5.50604 15.5713C7.11085 15.5713 7.75439 15.8264 8.88232 16.9781C11.0603 19.2021 12.1494 20.3141 13.0747 19.9227C14 19.5313 14 17.9587 14 14.8135Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M18 10L22 14M18 14L22 10", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }]
];

// packages/dsh-win-aigc/dsh/ui/icons.js
var h = React40.createElement;
function icon(shape, defaultSize) {
  return function({ size: size4 = defaultSize, ...props }) {
    return h(HugeiconsIcon, { icon: shape, size: size4, strokeWidth: 1.5, "aria-hidden": !0, ...props });
  };
}
var AppIcon = icon(SparklesIcon, 16), ImageIcon = icon(Image02Icon, 16), VideoIcon = icon(Film01Icon, 16), SearchIcon = icon(Search01Icon, 14), CloseIcon = icon(Cancel01Icon, 16), ChevronDownIcon = icon(ArrowDown01Icon, 14), ChevronLeftIcon = icon(ArrowLeft01Icon, 16), ChevronRightIcon = icon(ArrowRight01Icon, 16), CheckIcon = icon(Tick02Icon, 14), CheckCircleIcon = icon(CheckmarkCircle02Icon, 16), WarningIcon = icon(Alert02Icon, 16), AlertIcon = icon(AlertCircleIcon, 16), SpinnerIcon = icon(Loading03Icon, 16), SlidersIcon = icon(SlidersHorizontalIcon, 16), PlusIcon = icon(Add01Icon, 14), TrashIcon = icon(Delete02Icon, 16), RefreshIconGlyph = icon(RefreshIcon, 16), RetryIcon = icon(RotateClockwiseIcon, 16), FolderIcon = icon(FolderOpenIcon, 16), UploadIcon = icon(Upload04Icon, 16), CopyIcon = icon(Copy01Icon, 14), PlayGlyph = icon(PlayIcon, 16), PauseGlyph = icon(PauseIcon, 16), VolumeOnGlyph = icon(VolumeHighIcon, 16), VolumeOffGlyph = icon(VolumeMute02Icon, 16);
function VramRing({ ratio = 0, tone = "ok", size: size4 = 16 }) {
  let clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0)), r = 6, c = 2 * Math.PI * r, offset4 = c * (1 - clamped);
  return h(
    "svg",
    {
      className: "wa-vram-ring",
      "data-tone": tone,
      width: size4,
      height: size4,
      viewBox: "0 0 16 16",
      "aria-hidden": !0,
      focusable: "false"
    },
    h("circle", { className: "wa-vram-ring-track", cx: 8, cy: 8, r }),
    h("circle", {
      className: "wa-vram-ring-fill",
      cx: 8,
      cy: 8,
      r,
      strokeDasharray: c.toFixed(2),
      strokeDashoffset: offset4.toFixed(2),
      transform: "rotate(-90 8 8)"
    })
  );
}

// packages/dsh-win-aigc/dsh/ui/controls.js
var h2 = React41.createElement, { useEffect: useEffect22, useMemo: useMemo10, useRef: useRef21, useState: useState20 } = React41, PortalContainer = React41.createContext(null), usePortalContainer = () => React41.useContext(PortalContainer), Button = React41.forwardRef(function({ variant = "secondary", size: size4 = "md", busy = !1, disabled = !1, className = "", children, onClick, ...props }, ref) {
  return h2(
    "button",
    {
      ref,
      type: "button",
      ...props,
      className: "wa-button ".concat(className).trim(),
      "data-variant": variant,
      "data-size": size4,
      disabled: disabled && !busy,
      "aria-disabled": busy || void 0,
      "aria-busy": busy || void 0,
      onClick: busy ? void 0 : onClick
    },
    h2("span", { className: "wa-button-label" }, children),
    busy ? h2("span", { className: "wa-button-spinner", "aria-hidden": !0 }, h2(SpinnerIcon, { className: "wa-spin" })) : null
  );
}), IconButton = React41.forwardRef(function({ label, keys, children, className = "", size: size4 = "md", busy = !1, disabled = !1, side = "bottom", onClick, ...props }, ref) {
  let container = usePortalContainer();
  return h2(
    dist_exports8.Root,
    null,
    h2(dist_exports8.Trigger, { asChild: !0 }, h2("button", {
      ref,
      type: "button",
      className: "wa-icon-button ".concat(className).trim(),
      "data-size": size4,
      "aria-label": label,
      disabled: disabled && !busy,
      "aria-disabled": busy || void 0,
      "aria-busy": busy || void 0,
      onClick: busy ? void 0 : onClick,
      ...props
    }, busy ? h2(SpinnerIcon, { className: "wa-spin" }) : children)),
    h2(
      dist_exports8.Portal,
      { container },
      h2(
        dist_exports8.Content,
        { className: "wa-tooltip", side, sideOffset: 6, collisionPadding: 8 },
        label,
        keys ? h2("kbd", { className: "wa-kbd" }, keys) : null
      )
    )
  );
});
function WinAigcSelect({
  label,
  value,
  options: options2,
  onValueChange,
  disabled = !1,
  placeholder = "\u8BF7\u9009\u62E9",
  className = "",
  align = "start",
  side = "bottom"
}) {
  let container = usePortalContainer(), current = options2.find((opt) => opt.value === value);
  return h2(
    dist_exports4.Root,
    { value: value ?? "", onValueChange, disabled },
    h2(
      dist_exports4.Trigger,
      { className: "wa-select-trigger ".concat(className).trim(), "aria-label": label },
      h2(
        "span",
        { className: "wa-select-value" },
        h2(dist_exports4.Value, { placeholder }, current?.label ?? placeholder)
      ),
      h2(dist_exports4.Icon, { asChild: !0 }, h2(ChevronDownIcon, { className: "wa-chevron" }))
    ),
    h2(
      dist_exports4.Portal,
      { container },
      h2(
        dist_exports4.Content,
        {
          className: "wa-menu wa-select-content",
          position: "popper",
          side,
          align,
          sideOffset: 6,
          collisionPadding: 12
        },
        h2(
          dist_exports4.Viewport,
          { className: "wa-select-viewport" },
          options2.map((opt) => h2(
            dist_exports4.Item,
            {
              key: opt.value,
              value: opt.value,
              disabled: !!opt.disabled,
              className: "wa-menu-item wa-select-item"
            },
            h2(
              "span",
              { className: "wa-menu-main" },
              h2(dist_exports4.ItemText, null, opt.label),
              opt.note ? h2("span", { className: "wa-menu-note" }, opt.note) : null
            ),
            h2(dist_exports4.ItemIndicator, { className: "wa-menu-check" }, h2(CheckIcon))
          ))
        )
      )
    )
  );
}
function ToggleSwitch({ checked, onCheckedChange, disabled = !1, label, id }) {
  return h2(dist_exports5.Root, {
    id,
    className: "wa-switch",
    checked: !!checked,
    onCheckedChange,
    disabled,
    "aria-label": label
  }, h2(dist_exports5.Thumb, { className: "wa-switch-thumb" }));
}
function PanelAlert({ message, detail, actionLabel, onAction, onDismiss, busy = !1 }) {
  return h2(
    "div",
    { className: "wa-panel-alert", role: "alert" },
    h2("span", { className: "wa-panel-alert-icon", "aria-hidden": !0 }, h2(AlertIcon)),
    h2(
      "div",
      { className: "wa-panel-alert-body" },
      h2("div", { className: "wa-panel-alert-title" }, message),
      detail ? h2("div", { className: "wa-panel-alert-detail" }, detail) : null
    ),
    actionLabel && onAction ? h2(Button, { variant: "secondary", size: "sm", busy, onClick: onAction }, actionLabel) : null,
    onDismiss ? h2(IconButton, { label: "\u5173\u95ED\u63D0\u793A", size: "xs", onClick: onDismiss }, h2(CloseIcon, { size: 14 })) : null
  );
}
function FieldErrorBubble({ id, message }) {
  return message ? h2("div", { id, className: "wa-field-bubble", role: "alert" }, message) : null;
}
function DecodedImage({ src, alt, className = "", draggable = !1, onError }) {
  let [loadedSrc, setLoadedSrc] = useState20(""), [failedSrc, setFailedSrc] = useState20(""), imgRef = useRef21(null);
  useEffect22(() => {
    let node = imgRef.current;
    node && node.complete && node.naturalWidth > 0 && setLoadedSrc(src);
  }, [src]);
  let ready = loadedSrc === src && src !== "", failed = failedSrc === src && src !== "";
  return h2(
    "div",
    { className: "wa-img-wrap ".concat(className).trim(), "data-ready": ready ? "true" : "false" },
    !ready && !failed ? h2("div", { className: "wa-img-skeleton", "aria-hidden": !0 }) : null,
    failed ? h2("div", { className: "wa-img-fallback", role: "img", "aria-label": alt || "\u56FE\u7247\u6682\u4E0D\u53EF\u7528" }, "\u56FE\u7247\u6682\u4E0D\u53EF\u7528") : h2("img", {
      ref: imgRef,
      src,
      alt: alt || "",
      draggable,
      decoding: "async",
      className: "wa-img",
      onLoad: () => {
        setFailedSrc(""), setLoadedSrc(src);
      },
      onError: (e) => {
        setFailedSrc(src), onError?.(e);
      }
    })
  );
}
var sharedMuted = !1, muteListeners = /* @__PURE__ */ new Set();
function getSharedMuted() {
  return sharedMuted;
}
function setSharedMuted(next) {
  sharedMuted = !!next;
  for (let fn of muteListeners) fn(sharedMuted);
}
function formatClock(seconds) {
  let whole = Math.max(0, Math.floor(seconds || 0));
  return "".concat(Math.floor(whole / 60), ":").concat(String(whole % 60).padStart(2, "0"));
}
function VideoPlayer({ src, poster, title, autoPlay = !0 }) {
  let videoRef = useRef21(null), trackRef = useRef21(null), idleRef = useRef21(null), [playing, setPlaying] = useState20(!1), [time, setTime] = useState20(0), [duration, setDuration] = useState20(0), [muted, setMuted] = useState20(sharedMuted), [still, setStill] = useState20(!1);
  useEffect22(() => (muteListeners.add(setMuted), () => {
    muteListeners.delete(setMuted), clearTimeout(idleRef.current);
  }), []);
  let wake = () => {
    setStill(!1), clearTimeout(idleRef.current), idleRef.current = setTimeout(() => setStill(!0), 2e3);
  }, toggle = () => {
    let node = videoRef.current;
    node && (node.paused ? node.play?.().catch(() => {
    }) : node.pause?.());
  }, seek = (event) => {
    let node = videoRef.current, bar = trackRef.current?.getBoundingClientRect();
    if (!node || !bar?.width || !Number.isFinite(node.duration) || node.duration <= 0) return;
    let ratio = Math.min(1, Math.max(0, (event.clientX - bar.left) / bar.width));
    node.currentTime = ratio * node.duration, setTime(node.currentTime);
  }, progress = duration > 0 ? Math.min(1, time / duration) : 0;
  return h2(
    "div",
    {
      className: "wa-video-player",
      "data-playing": playing ? "true" : void 0,
      "data-still": playing && still ? "true" : void 0,
      onPointerMove: wake,
      onPointerLeave: () => setStill(!0)
    },
    h2("video", {
      ref: videoRef,
      src,
      poster,
      playsInline: !0,
      loop: !0,
      preload: "metadata",
      autoPlay,
      muted,
      "aria-label": title || "\u89C6\u9891\u64AD\u653E",
      onClick: toggle,
      onPlay: () => {
        setPlaying(!0), wake();
      },
      onPause: () => setPlaying(!1),
      onTimeUpdate: (e) => setTime(e.currentTarget.currentTime || 0),
      onLoadedMetadata: (e) => setDuration(e.currentTarget.duration || 0)
    }),
    playing ? null : h2(
      "button",
      { type: "button", className: "wa-video-big-play", "aria-label": "\u64AD\u653E\u89C6\u9891", onClick: toggle },
      h2(PlayGlyph, { size: 22 })
    ),
    h2(
      "div",
      { className: "wa-video-bar" },
      h2("button", {
        type: "button",
        className: "wa-video-btn",
        "aria-label": playing ? "\u6682\u505C" : "\u64AD\u653E",
        onClick: toggle
      }, h2(playing ? PauseGlyph : PlayGlyph)),
      h2("span", { className: "wa-video-time" }, "".concat(formatClock(time), " / ").concat(formatClock(duration))),
      h2("div", {
        ref: trackRef,
        className: "wa-video-track",
        role: "slider",
        tabIndex: 0,
        "aria-label": "\u64AD\u653E\u8FDB\u5EA6",
        "aria-valuemin": 0,
        "aria-valuemax": Math.round(duration),
        "aria-valuenow": Math.round(time),
        "aria-valuetext": formatClock(time),
        onPointerDown: (e) => {
          e.currentTarget.setPointerCapture?.(e.pointerId), seek(e);
        },
        onPointerMove: (e) => {
          e.currentTarget.hasPointerCapture?.(e.pointerId) && seek(e);
        }
      }, h2("i", { style: { transform: "scaleX(".concat(progress, ")") } })),
      h2("button", {
        type: "button",
        className: "wa-video-btn",
        "aria-label": muted ? "\u6253\u5F00\u58F0\u97F3" : "\u9759\u97F3",
        onClick: () => setSharedMuted(!muted)
      }, h2(muted ? VolumeOffGlyph : VolumeOnGlyph))
    )
  );
}
function useToast() {
  let [message, setMessage] = useState20(null);
  return useMemo10(() => ({
    message,
    show: (text, { stay = !1, undo, undoLabel = "\u64A4\u9500", tone = "neutral" } = {}) => setMessage({ text, stay, undo, undoLabel, tone, key: Date.now() + Math.random() }),
    hide: () => setMessage(null)
  }), [message]);
}
function Toast({ toast }) {
  let { message } = toast, [paused, setPaused] = useState20(!1), left = useRef21(0), started = useRef21(0), duration = message?.undo ? 8e3 : 4e3;
  return useEffect22(() => {
    left.current = duration, setPaused(!1);
  }, [message?.key]), useEffect22(() => {
    if (!message || message.stay || paused) return;
    started.current = performance.now();
    let timer = setTimeout(toast.hide, Math.max(0, left.current));
    return () => {
      clearTimeout(timer), left.current = Math.max(0, left.current - (performance.now() - started.current));
    };
  }, [message?.key, paused]), message ? h2(
    "div",
    {
      className: "wa-toast",
      role: "status",
      "data-tone": message.tone,
      "data-paused": paused ? "true" : void 0,
      onPointerEnter: () => setPaused(!0),
      onPointerLeave: () => setPaused(!1)
    },
    h2("span", { className: "wa-toast-text" }, message.text),
    message.undo ? h2("button", {
      type: "button",
      className: "wa-toast-action",
      onClick: () => {
        toast.hide(), message.undo();
      }
    }, message.undoLabel) : null,
    message.stay ? null : h2("i", { key: message.key, className: "wa-toast-timer", style: { animationDuration: "".concat(duration, "ms") } })
  ) : null;
}

// packages/dsh-win-aigc/dsh/ui/checklist.js
var h3 = React42.createElement, STATUS_META = {
  ok: { label: "\u901A\u8FC7", Icon: CheckCircleIcon },
  warning: { label: "\u6CE8\u610F", Icon: WarningIcon },
  blocked: { label: "\u672A\u5C31\u7EEA", Icon: AlertIcon }
};
function UnsupportedPlatformView({ message }) {
  return h3(
    "div",
    { className: "wa-center-view" },
    h3(
      "div",
      { className: "wa-empty" },
      h3("h2", { className: "wa-empty-title" }, message || "\u672C\u5730\u751F\u6210\u9700\u8981 Windows \u7CFB\u7EDF\u4E0E NVIDIA \u663E\u5361"),
      h3("p", { className: "wa-empty-text" }, "\u5F53\u524D\u8BBE\u5907\u4E0D\u652F\u6301\u672C\u5730\u751F\u6210\uFF0C\u8BF7\u5728\u88C5\u6709 12 GB \u53CA\u4EE5\u4E0A\u663E\u5B58 NVIDIA \u663E\u5361\u7684 Windows \u7535\u8111\u4E0A\u4F7F\u7528\u3002")
    )
  );
}
function ChecklistView({
  doctor,
  checking,
  error,
  onRecheck,
  canEnterGallery = !1,
  onEnterGallery
}) {
  let checks = doctor?.checks ?? [], blockedCount = checks.filter((c) => c.status === "blocked").length;
  return h3(
    "div",
    { className: "wa-center-view" },
    h3(
      "div",
      { className: "wa-checklist" },
      h3(
        "div",
        { className: "wa-checklist-head" },
        h3(
          "div",
          null,
          h3("h2", { className: "wa-checklist-title" }, "\u73AF\u5883\u68C0\u67E5\u6E05\u5355"),
          h3(
            "p",
            { className: "wa-checklist-sub" },
            blockedCount > 0 ? "\u8FD8\u6709 ".concat(blockedCount, " \u9879\u672A\u5C31\u7EEA\uFF0C\u8865\u9F50\u540E\u70B9\u51FB\u91CD\u65B0\u68C0\u6D4B\u5373\u53EF\u5F00\u59CB\u4F7F\u7528") : "\u56FE\u7247\u4E0E\u89C6\u9891\u5F15\u64CE\u5747\u5DF2\u5C31\u7EEA"
          )
        ),
        h3(
          "div",
          { className: "wa-env-actions" },
          canEnterGallery ? h3(Button, { variant: "secondary", size: "md", onClick: onEnterGallery }, "\u8FD4\u56DE\u753B\u5ECA") : null,
          h3(
            Button,
            { variant: "primary", size: "md", busy: checking, onClick: onRecheck },
            h3(RefreshIconGlyph, { size: 15 }),
            "\u91CD\u65B0\u68C0\u6D4B"
          )
        )
      ),
      error ? h3(PanelAlert, {
        message: error.message || "\u73AF\u5883\u68C0\u6D4B\u5931\u8D25",
        detail: "\u8BF7\u786E\u8BA4\u672C\u5730\u751F\u6210\u6838\u5FC3\u8FD0\u884C\u6B63\u5E38\uFF0C\u5E76\u5728\u8BBE\u7F6E\u4E2D\u6838\u5BF9 ComfyUI \u4E0E Tela \u8DEF\u5F84\u3002",
        actionLabel: "\u91CD\u8BD5",
        onAction: onRecheck,
        busy: checking
      }) : null,
      checks.length ? h3(
        "ul",
        { className: "wa-check-list", "aria-label": "\u73AF\u5883\u68C0\u6D4B\u7ED3\u679C" },
        checks.map((item) => {
          let meta = STATUS_META[item.status] || STATUS_META.warning, missing = Array.isArray(item.details?.missing) ? item.details.missing : [];
          return h3(
            "li",
            { key: item.id, className: "wa-check-row", "data-status": item.status },
            h3("span", { className: "wa-check-icon", "data-status": item.status }, h3(meta.Icon, { size: 18 })),
            h3(
              "div",
              { className: "wa-check-body" },
              h3(
                "div",
                { className: "wa-check-top" },
                h3("span", { className: "wa-check-name" }, item.name),
                h3("span", { className: "wa-check-tag", "data-status": item.status }, meta.label)
              ),
              h3("p", { className: "wa-check-msg" }, item.message),
              item.hint ? h3("p", { className: "wa-check-hint" }, item.hint) : null,
              missing.length ? h3(
                "ul",
                { className: "wa-missing-list" },
                missing.map((m, idx) => h3(
                  "li",
                  { key: idx, className: "wa-missing-item" },
                  h3("span", { className: "wa-missing-file" }, m.filename || m.node || m.message),
                  m.target_dir ? h3("span", { className: "wa-missing-dir" }, "\u653E\u5165 ".concat(m.target_dir)) : null
                ))
              ) : null
            )
          );
        })
      ) : error ? null : h3("div", { className: "wa-empty" }, h3("p", { className: "wa-empty-text" }, "\u6B63\u5728\u68C0\u6D4B\u672C\u673A\u663E\u5361\u4E0E\u5F15\u64CE\u73AF\u5883"))
    )
  );
}

// packages/dsh-win-aigc/dsh/ui/composer.js
var React43 = __toESM(require("react"), 1);

// packages/dsh-win-aigc/dsh/ui/model.js
var RPC_CHANNEL = "/dsh-win-aigc", MEDIA_BASE = "/dsh-win-aigc/media";
var ALLOWED_IMPORT_TYPES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/bmp"]), SIZE_PRESETS = [
  { key: "768x1344", width: 768, height: 1344, label: "9:16 \u7AD6\u5C4F", detail: "768\xD71344" },
  { key: "1024x1024", width: 1024, height: 1024, label: "1:1 \u65B9\u5F62", detail: "1024\xD71024" },
  { key: "1344x768", width: 1344, height: 768, label: "16:9 \u6A2A\u5C4F", detail: "1344\xD7768" },
  { key: "896x1152", width: 896, height: 1152, label: "3:4 \u7AD6\u56FE", detail: "896\xD71152" },
  { key: "1152x896", width: 1152, height: 896, label: "4:3 \u6A2A\u56FE", detail: "1152\xD7896" }
];
function createCall(rpc) {
  return async function(endpoint, payload = {}, signal) {
    let body = payload ?? {}, result = await rpc.call(RPC_CHANNEL, endpoint, body, signal);
    if (result?.ok === !0) return result.value;
    let err = new Error(result?.error?.message || "\u672C\u5730\u751F\u6210\u8BF7\u6C42\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5");
    throw err.code = result?.error?.details?.domainCode || result?.error?.code || "win_aigc_error", err.details = result?.error?.details || {}, err;
  };
}
function isAbort(error) {
  return error?.name === "AbortError" || error?.code === "aborted";
}
function generateRequestId(prefix = "ui") {
  return typeof crypto < "u" && typeof crypto.randomUUID == "function" ? "".concat(prefix, "_").concat(crypto.randomUUID().replace(/-/g, "")) : "".concat(prefix, "_").concat(Date.now().toString(36), "_").concat(Math.random().toString(36).slice(2, 10));
}
function mediaUrl(assetId, kind = "thumb", { includeDeleted = !1 } = {}) {
  let suffix = includeDeleted ? "?include_deleted=1" : "";
  return "".concat(MEDIA_BASE, "/").concat(encodeURIComponent(assetId), "/").concat(kind).concat(suffix);
}
function assetRatio(item) {
  let w = Number(item?.width ?? item?.params?.width ?? 0), h9 = Number(item?.height ?? item?.params?.height ?? 0);
  return w > 0 && h9 > 0 ? Math.max(0.45, Math.min(2.25, w / h9)) : 768 / 1344;
}
function formatDuration(ms) {
  let total = Math.max(0, Math.round((Number(ms) || 0) / 1e3)), m = Math.floor(total / 60), s = total % 60;
  return m > 0 ? "".concat(m, ":").concat(String(s).padStart(2, "0")) : "".concat(s, " \u79D2");
}
function formatElapsed(startedAt, finishedAt) {
  if (!startedAt || !finishedAt || finishedAt < startedAt) return "";
  let secs = finishedAt - startedAt;
  if (secs < 60) return "".concat(secs.toFixed(1), " \u79D2");
  let m = Math.floor(secs / 60), s = Math.round(secs % 60);
  return "".concat(m, " \u5206 ").concat(s, " \u79D2");
}
function formatTime(epochSeconds) {
  if (!epochSeconds) return "";
  let d = new Date(epochSeconds * 1e3);
  if (Number.isNaN(d.getTime())) return "";
  let now = /* @__PURE__ */ new Date(), sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate(), hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
  return sameDay ? "".concat(hh, ":").concat(mm) : "".concat(d.getMonth() + 1, "/").concat(d.getDate(), " ").concat(hh, ":").concat(mm);
}
function formatGb(value) {
  let n = Number(value);
  return Number.isFinite(n) ? "".concat(n.toFixed(1), " GB") : "";
}
function mergeJobs(prev, incoming) {
  if (!Array.isArray(incoming) || incoming.length === 0) return prev;
  let map = new Map(prev.map((j) => [j.id, j]));
  for (let job of incoming)
    map.set(job.id, job);
  return [...map.values()].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0));
}
function sizePresetsForWorkflow(workflow) {
  let limW = workflow?.limits?.width, limH = workflow?.limits?.height, filtered = SIZE_PRESETS.filter((p) => !(limW && (p.width < limW.min || p.width > limW.max) || limH && (p.height < limH.min || p.height > limH.max)));
  return filtered.length ? filtered : SIZE_PRESETS;
}
function findPresetKey(width, height, presets = SIZE_PRESETS) {
  let exact = presets.find((p) => p.width === width && p.height === height);
  return exact ? exact.key : presets[0].key;
}
function engineLabel(engineId) {
  return engineId === "comfyui" ? "ComfyUI" : engineId === "tela" ? "Tela" : engineId === "mock" ? "Mock \u5F15\u64CE" : engineId || "\u672A\u77E5\u5F15\u64CE";
}
function statusBadgeInfo(status, activeJobsCount) {
  if (!status) return { tone: "neutral", text: "\u8FDE\u63A5\u4E2D", vramText: "", ratio: 0 };
  let gpu = status.gpu, vramText = gpu ? "\u5269\u4F59 ".concat(formatGb(gpu.free_gb)) : status.engine_mode === "mock" ? "\u96F6\u663E\u5B58\u6A21\u5F0F" : "", ratio = gpu && gpu.total_mib > 0 ? Math.max(0, Math.min(1, gpu.used_mib / gpu.total_mib)) : 0;
  if (status.paused) return { tone: "warn", text: "\u5DF2\u6682\u505C", vramText, ratio };
  let running = Number(status.queue?.running ?? 0), queued = Number(status.queue?.queued ?? 0);
  if (running > 0) return { tone: "accent", text: queued > 0 ? "\u751F\u6210\u4E2D ".concat(running, " \u6392\u961F ").concat(queued) : "\u751F\u6210\u4E2D", vramText, ratio };
  if (queued > 0 || activeJobsCount > 0) return { tone: "warn", text: "\u6392\u961F ".concat(queued || activeJobsCount), vramText, ratio };
  let engines = Object.values(status.engines || {});
  return !engines.some((e) => e.available) && engines.length > 0 ? { tone: "error", text: "\u672A\u5C31\u7EEA", vramText, ratio } : { tone: "ok", text: "\u5C31\u7EEA", vramText, ratio };
}
async function readImageFileForImport(file) {
  if (!file) throw new Error("\u6CA1\u6709\u9009\u62E9\u56FE\u7247\u6587\u4EF6");
  let guessed = (file.type || "").toLowerCase() || guessImageMime(file.name);
  if (!ALLOWED_IMPORT_TYPES.has(guessed))
    throw new Error("\u4EC5\u652F\u6301 PNG\u3001JPEG\u3001WebP \u6216 BMP \u683C\u5F0F\u7684\u56FE\u7247");
  if (file.size <= 0) throw new Error("\u56FE\u7247\u6587\u4EF6\u4E3A\u7A7A");
  if (file.size > 52428800) {
    let mb = (file.size / 1048576).toFixed(1);
    throw new Error("\u56FE\u7247\u5927\u5C0F ".concat(mb, " MB\uFF0C\u8D85\u51FA 50 MB \u4E0A\u9650\uFF0C\u8BF7\u538B\u7F29\u540E\u518D\u8BD5"));
  }
  let buffer = typeof file.arrayBuffer == "function" ? await file.arrayBuffer() : await new Promise((resolve, reject) => {
    let reader = new FileReader();
    reader.onload = () => resolve(reader.result), reader.onerror = () => reject(new Error("\u8BFB\u53D6\u56FE\u7247\u5931\u8D25")), reader.readAsArrayBuffer(file);
  }), bytes = new Uint8Array(buffer), binary = "", chunk = 32768;
  for (let i = 0; i < bytes.length; i += chunk)
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return { data: btoa(binary), media_type: guessed };
}
function guessImageMime(name = "") {
  let lower = String(name).toLowerCase();
  return lower.endsWith(".png") ? "image/png" : lower.endsWith(".jpg") || lower.endsWith(".jpeg") ? "image/jpeg" : lower.endsWith(".webp") ? "image/webp" : lower.endsWith(".bmp") ? "image/bmp" : "";
}
function computeJustifiedRows(items, containerWidth, { targetHeight = 256, maxRowHeight = 320, gap = 12 } = {}) {
  if (!items.length) return [];
  let width = containerWidth > 0 ? containerWidth : 960, rows = [], row = [], ratioSum = 0;
  for (let item of items) {
    let ratio = assetRatio(item);
    row.push({ item, ratio }), ratioSum += ratio;
    let gapsWidth = Math.max(0, row.length - 1) * gap;
    if (ratioSum * targetHeight + gapsWidth >= width) {
      let height = Math.max(150, Math.min(maxRowHeight, (width - gapsWidth) / ratioSum));
      rows.push({
        height,
        cards: row.map((entry) => ({
          item: entry.item,
          ratio: entry.ratio,
          width: entry.ratio * height,
          height
        }))
      }), row = [], ratioSum = 0;
    }
  }
  if (row.length) {
    let gapsWidth = Math.max(0, row.length - 1) * gap, fillHeight = (width - gapsWidth) / ratioSum, height = Math.min(maxRowHeight, Math.max(180, fillHeight <= maxRowHeight * 1.15 ? fillHeight : targetHeight)), justify = fillHeight <= maxRowHeight * 1.15;
    rows.push({
      height,
      cards: row.map((entry) => ({
        item: entry.item,
        ratio: entry.ratio,
        width: justify ? entry.ratio * height : Math.min(width, entry.ratio * height),
        height
      }))
    });
  }
  return rows;
}

// packages/dsh-win-aigc/dsh/ui/composer.js
var h4 = React43.createElement, { useEffect: useEffect23, useMemo: useMemo11, useRef: useRef22, useState: useState21 } = React43, COUNT_OPTIONS = Array.from({ length: 8 }, (_, idx) => ({
  value: String(idx + 1),
  label: "".concat(idx + 1, " \u5F20")
}));
function FirstFramePicker({ imageAssets, selectedId, onPick, disabled }) {
  let container = usePortalContainer(), [open, setOpen] = useState21(!1);
  return h4(
    dist_exports2.Root,
    { open, onOpenChange: setOpen },
    h4(
      dist_exports2.Trigger,
      { asChild: !0 },
      h4(
        Button,
        { variant: "secondary", size: "sm", disabled },
        h4(ImageIcon, { size: 14 }),
        "\u4ECE\u6210\u54C1\u9009"
      )
    ),
    h4(
      dist_exports2.Portal,
      { container },
      h4(
        dist_exports2.Content,
        {
          className: "wa-menu wa-popover-panel wa-picker-popover",
          side: "top",
          align: "start",
          sideOffset: 8,
          collisionPadding: 12,
          "aria-label": "\u9009\u62E9\u6210\u54C1\u4F5C\u4E3A\u89C6\u9891\u9996\u5E27"
        },
        h4(
          "div",
          { className: "wa-pop-head" },
          h4("h3", { className: "wa-pop-title" }, "\u9009\u62E9\u9996\u5E27\u56FE\u7247")
        ),
        imageAssets.length ? h4(
          "div",
          { className: "wa-picker-grid" },
          imageAssets.slice(0, 24).map((asset) => h4("button", {
            key: asset.id,
            type: "button",
            className: "wa-picker-item",
            "aria-pressed": selectedId === asset.id,
            "aria-label": asset.prompt ? "\u9009\u62E9 ".concat(asset.prompt.slice(0, 24)) : "\u9009\u62E9\u56FE\u7247 ".concat(asset.id),
            onClick: () => {
              onPick(asset), setOpen(!1);
            }
          }, h4(DecodedImage, { src: mediaUrl(asset.id, asset.has_thumb ? "thumb" : "file"), alt: asset.prompt || "" })))
        ) : h4("p", { className: "wa-empty-note" }, "\u8FD8\u6CA1\u6709\u53EF\u7528\u56FE\u7247\uFF0C\u5148\u751F\u6210\u56FE\u7247\u6216\u4ECE\u672C\u673A\u5BFC\u5165\u4E00\u5F20\u3002")
      )
    )
  );
}
function MoreParamsPopover({
  kind,
  workflow,
  availableLoras,
  draft,
  onPatch
}) {
  let container = usePortalContainer(), [open, setOpen] = useState21(!1), limits = workflow?.limits || {}, maxLoras = Number(limits.max_loras ?? 4), framesChoices = Array.isArray(limits.frames_choices) && limits.frames_choices.length ? limits.frames_choices : [97, 121], hasCustom = kind === "image" ? !!(draft.loras.length || draft.seed.trim() || draft.steps !== "" || draft.cfg !== "") : !!(draft.seed.trim() || draft.frames !== (workflow?.defaults?.frames ?? 97) || draft.audio !== (workflow?.defaults?.audio ?? "generate") || draft.shift && draft.shift !== (workflow?.defaults?.shift ?? "7/3")), addLora = () => {
    if (!availableLoras.length || draft.loras.length >= maxLoras) return;
    let unused = availableLoras.find((name) => !draft.loras.some((item) => item.name === name)) || availableLoras[0];
    onPatch({ loras: [...draft.loras, { name: unused, weight: 1 }] });
  }, updateLora = (index2, patch) => {
    onPatch({
      loras: draft.loras.map((item, idx) => idx === index2 ? { ...item, ...patch } : item)
    });
  }, removeLora = (index2) => {
    onPatch({ loras: draft.loras.filter((_, idx) => idx !== index2) });
  };
  return h4(
    dist_exports2.Root,
    { open, onOpenChange: setOpen },
    h4(
      dist_exports2.Trigger,
      { asChild: !0 },
      h4(
        Button,
        { variant: "quiet", size: "sm", "aria-label": "\u66F4\u591A\u53C2\u6570" },
        h4(SlidersIcon, { size: 14 }),
        "\u66F4\u591A\u53C2\u6570",
        hasCustom ? h4("span", { className: "wa-params-dot", "aria-hidden": !0 }) : null
      )
    ),
    h4(
      dist_exports2.Portal,
      { container },
      h4(
        dist_exports2.Content,
        {
          className: "wa-menu wa-popover-panel wa-params-popover",
          side: "top",
          align: "end",
          sideOffset: 8,
          collisionPadding: 12,
          "aria-label": "\u66F4\u591A\u751F\u6210\u53C2\u6570"
        },
        h4(
          "div",
          { className: "wa-pop-head" },
          h4("h3", { className: "wa-pop-title" }, "\u66F4\u591A\u53C2\u6570"),
          hasCustom ? h4(Button, {
            variant: "quiet",
            size: "sm",
            onClick: () => onPatch({
              steps: "",
              cfg: "",
              seed: "",
              loras: [],
              frames: workflow?.defaults?.frames ?? 97,
              shift: workflow?.defaults?.shift ?? "7/3",
              audio: workflow?.defaults?.audio ?? "generate"
            })
          }, "\u6062\u590D\u9ED8\u8BA4") : null
        ),
        kind === "image" ? h4(
          React43.Fragment,
          null,
          h4(
            "div",
            { className: "wa-form-grid" },
            h4(
              "label",
              { className: "wa-field" },
              h4("span", { className: "wa-field-label" }, "\u6B65\u6570 (".concat(limits.steps?.min ?? 1, "\u2013").concat(limits.steps?.max ?? 50, ")")),
              h4("input", {
                className: "wa-input",
                type: "text",
                inputMode: "numeric",
                value: draft.steps,
                placeholder: String(workflow?.defaults?.steps ?? 8),
                "aria-label": "\u6B65\u6570",
                onChange: (e) => onPatch({ steps: e.target.value.replace(/[^\d]/g, "") })
              })
            ),
            h4(
              "label",
              { className: "wa-field" },
              h4("span", { className: "wa-field-label" }, "\u5F15\u5BFC\u5F3A\u5EA6 (CFG)"),
              h4("input", {
                className: "wa-input",
                type: "text",
                inputMode: "decimal",
                value: draft.cfg,
                placeholder: String(workflow?.defaults?.cfg ?? 1),
                "aria-label": "CFG",
                onChange: (e) => onPatch({ cfg: e.target.value.replace(/[^\d.]/g, "") })
              })
            )
          ),
          h4(
            "label",
            { className: "wa-field" },
            h4("span", { className: "wa-field-label" }, "\u968F\u673A\u79CD\u5B50"),
            h4("input", {
              className: "wa-input",
              type: "text",
              inputMode: "numeric",
              value: draft.seed,
              placeholder: "\u7559\u7A7A\u6BCF\u6B21\u968F\u673A",
              "aria-label": "\u968F\u673A\u79CD\u5B50",
              onChange: (e) => onPatch({ seed: e.target.value.replace(/[^\d]/g, "") })
            })
          ),
          h4("div", { className: "wa-pop-sep" }),
          h4(
            "div",
            { className: "wa-field" },
            h4(
              "div",
              { className: "wa-pop-head" },
              h4("span", { className: "wa-field-label" }, "LoRA (".concat(draft.loras.length, "/").concat(maxLoras, ")")),
              h4(Button, {
                variant: "quiet",
                size: "sm",
                disabled: !availableLoras.length || draft.loras.length >= maxLoras,
                onClick: addLora
              }, h4(PlusIcon, { size: 13 }), "\u6DFB\u52A0")
            ),
            draft.loras.length ? h4(
              "div",
              { className: "wa-lora-list" },
              draft.loras.map((item, idx) => h4(
                "div",
                { key: idx, className: "wa-lora-row" },
                h4(WinAigcSelect, {
                  label: "\u7B2C ".concat(idx + 1, " \u4E2A LoRA"),
                  className: "wa-lora-select",
                  value: item.name,
                  options: availableLoras.map((name) => ({ value: name, label: name })),
                  onValueChange: (name) => updateLora(idx, { name })
                }),
                h4("input", {
                  className: "wa-input wa-lora-weight",
                  type: "text",
                  inputMode: "decimal",
                  value: item.weight,
                  "aria-label": "\u7B2C ".concat(idx + 1, " \u4E2A LoRA \u6743\u91CD"),
                  onChange: (e) => updateLora(idx, { weight: e.target.value.replace(/[^\d.-]/g, "") })
                }),
                h4(IconButton, {
                  label: "\u79FB\u9664\u6B64 LoRA",
                  size: "xs",
                  onClick: () => removeLora(idx)
                }, h4(TrashIcon, { size: 14 }))
              ))
            ) : h4(
              "p",
              { className: "wa-empty-note" },
              availableLoras.length ? "\u70B9\u51FB\u300C\u6DFB\u52A0\u300D\u53E0\u52A0\u672C\u673A ComfyUI \u7684 LoRA \u6743\u91CD" : "\u5F53\u524D\u5F15\u64CE\u6CA1\u6709\u68C0\u6D4B\u5230\u53EF\u7528 LoRA \u6587\u4EF6"
            )
          )
        ) : h4(
          React43.Fragment,
          null,
          h4(
            "div",
            { className: "wa-form-grid" },
            h4(
              "div",
              { className: "wa-field" },
              h4("span", { className: "wa-field-label" }, "\u89C6\u9891\u5E27\u6570"),
              h4(WinAigcSelect, {
                label: "\u89C6\u9891\u5E27\u6570",
                value: String(draft.frames),
                options: framesChoices.map((f) => ({
                  value: String(f),
                  label: "".concat(f, " \u5E27"),
                  note: "\u7EA6 ".concat((f / 24).toFixed(1), " \u79D2")
                })),
                onValueChange: (val) => onPatch({ frames: Number(val) })
              })
            ),
            h4(
              "label",
              { className: "wa-field" },
              h4("span", { className: "wa-field-label" }, "Shift"),
              h4("input", {
                className: "wa-input",
                type: "text",
                value: draft.shift,
                placeholder: "7/3",
                "aria-label": "Shift",
                onChange: (e) => onPatch({ shift: e.target.value })
              })
            )
          ),
          h4(
            "div",
            { className: "wa-pop-row" },
            h4("label", { htmlFor: "wa-audio-switch", className: "wa-pop-label" }, "\u751F\u6210\u5185\u7F6E\u97F3\u9891"),
            h4(ToggleSwitch, {
              id: "wa-audio-switch",
              label: "\u751F\u6210\u5185\u7F6E\u97F3\u9891",
              checked: draft.audio === "generate",
              onCheckedChange: (checked) => onPatch({ audio: checked ? "generate" : "none" })
            })
          ),
          h4(
            "label",
            { className: "wa-field" },
            h4("span", { className: "wa-field-label" }, "\u968F\u673A\u79CD\u5B50"),
            h4("input", {
              className: "wa-input",
              type: "text",
              inputMode: "numeric",
              value: draft.seed,
              placeholder: "\u7559\u7A7A\u6BCF\u6B21\u968F\u673A",
              "aria-label": "\u968F\u673A\u79CD\u5B50",
              onChange: (e) => onPatch({ seed: e.target.value.replace(/[^\d]/g, "") })
            })
          )
        )
      )
    )
  );
}
function Composer({
  draft,
  onPatch,
  options: options2,
  capabilities,
  imageAssets,
  submitting,
  importing,
  promptRef,
  onImportImage,
  onSubmit,
  onOpenChecklist
}) {
  let fileInputRef = useRef22(null), [dragOver, setDragOver] = useState21(!1), [fieldError, setFieldError] = useState21(""), workflows = useMemo11(() => (options2?.workflows ?? []).filter((wf) => wf.kind === draft.kind), [options2, draft.kind]), activeWorkflow = useMemo11(() => workflows.find((wf) => wf.id === draft.workflowId) || workflows.find((wf) => wf.default) || workflows[0] || null, [workflows, draft.workflowId]);
  useEffect23(() => {
    if (activeWorkflow && activeWorkflow.id !== draft.workflowId) {
      let presets = sizePresetsForWorkflow(activeWorkflow), defW = activeWorkflow.defaults?.width ?? 768, defH = activeWorkflow.defaults?.height ?? 1344;
      onPatch({
        workflowId: activeWorkflow.id,
        sizeKey: findPresetKey(defW, defH, presets),
        frames: activeWorkflow.defaults?.frames ?? draft.frames,
        shift: activeWorkflow.defaults?.shift ?? draft.shift,
        audio: activeWorkflow.defaults?.audio ?? draft.audio
      });
    }
  }, [activeWorkflow?.id]);
  let sizePresets = useMemo11(() => sizePresetsForWorkflow(activeWorkflow), [activeWorkflow]), selectedSize = sizePresets.find((p) => p.key === draft.sizeKey) || sizePresets[0], cap = capabilities?.[draft.kind], modeBlocked = cap ? !cap.available : !1, availableLoras = options2?.loras ?? [];
  async function handleFiles(files) {
    let file = [...files || []].find((item) => item && (item.type?.startsWith("image/") || /\.(png|jpe?g|webp|bmp)$/i.test(item.name || "")));
    if (file) {
      setFieldError("");
      try {
        let payload = await readImageFileForImport(file), asset = await onImportImage(payload);
        asset && onPatch({ kind: "video", inputAsset: asset });
      } catch (err) {
        setFieldError(err?.message || "\u5BFC\u5165\u9996\u5E27\u56FE\u7247\u5931\u8D25");
      }
    }
  }
  function validateAndSubmit() {
    if (submitting || modeBlocked) return;
    let prompt = draft.prompt.trim();
    if (!prompt) {
      setFieldError("\u8BF7\u5148\u8F93\u5165\u63D0\u793A\u8BCD"), promptRef.current?.focus();
      return;
    }
    if (draft.kind === "video" && !draft.inputAsset?.id) {
      setFieldError("\u56FE\u751F\u89C6\u9891\u9700\u8981\u5148\u9009\u62E9\u6216\u5BFC\u5165\u4E00\u5F20\u9996\u5E27\u56FE\u7247");
      return;
    }
    let payload = {
      kind: draft.kind,
      prompt,
      count: draft.kind === "image" ? draft.count : 1,
      workflow_id: activeWorkflow?.id,
      width: selectedSize.width,
      height: selectedSize.height
    };
    if (draft.seed.trim() !== "") {
      let parsedSeed = Number.parseInt(draft.seed.trim(), 10);
      if (!Number.isSafeInteger(parsedSeed) || parsedSeed < 0) {
        setFieldError("\u968F\u673A\u79CD\u5B50\u5FC5\u987B\u662F\u975E\u8D1F\u6574\u6570");
        return;
      }
      payload.seed = parsedSeed;
    }
    if (draft.kind === "image") {
      if (draft.steps !== "") {
        let steps = Number.parseInt(draft.steps, 10);
        if (!Number.isSafeInteger(steps) || steps < 1 || steps > 200) {
          setFieldError("\u6B65\u6570\u5FC5\u987B\u662F 1 \u5230 200 \u4E4B\u95F4\u7684\u6574\u6570");
          return;
        }
        payload.steps = steps;
      }
      if (draft.cfg !== "") {
        let cfg = Number(draft.cfg);
        if (!Number.isFinite(cfg) || cfg < 0 || cfg > 50) {
          setFieldError("CFG \u6570\u503C\u65E0\u6548");
          return;
        }
        payload.cfg = cfg;
      }
      if (draft.loras.length) {
        let parsedLoras = [];
        for (let item of draft.loras) {
          let weight = Number(item.weight);
          if (!Number.isFinite(weight) || weight < -4 || weight > 4) {
            setFieldError("LoRA ".concat(item.name, " \u7684\u6743\u91CD\u9700\u5728 -4 \u5230 4 \u4E4B\u95F4"));
            return;
          }
          parsedLoras.push({ name: item.name, weight });
        }
        payload.loras = parsedLoras;
      }
    } else
      payload.input_asset_id = draft.inputAsset.id, payload.frames = Number(draft.frames) || 97, draft.shift.trim() && (payload.shift = draft.shift.trim()), payload.audio = draft.audio === "none" ? "none" : "generate";
    setFieldError(""), onSubmit(payload);
  }
  return h4(
    "div",
    { className: "wa-composer-wrap" },
    h4(
      "div",
      {
        className: "wa-composer",
        role: "group",
        "aria-label": "\u751F\u6210\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570",
        "data-drag-over": dragOver ? "true" : void 0,
        onDragOver: (e) => {
          e.dataTransfer?.types?.includes("Files") && (e.preventDefault(), setDragOver(!0));
        },
        onDragLeave: (e) => {
          e.currentTarget.contains(e.relatedTarget) || setDragOver(!1);
        },
        onDrop: (e) => {
          e.preventDefault(), setDragOver(!1), e.dataTransfer?.files?.length && handleFiles(e.dataTransfer.files);
        },
        onPaste: (e) => {
          let files = [...e.clipboardData?.files || []];
          files.length && (e.preventDefault(), handleFiles(files));
        }
      },
      modeBlocked ? h4(
        "div",
        { className: "wa-mode-hint", role: "status" },
        h4("span", null, draft.kind === "video" ? "\u89C6\u9891\u5F15\u64CE Tela \u6216\u6A21\u578B\u672A\u5C31\u7EEA\uFF0C\u6682\u4E0D\u53EF\u751F\u6210\u89C6\u9891" : "\u751F\u56FE\u5F15\u64CE ComfyUI \u6216\u6A21\u578B\u672A\u5C31\u7EEA\uFF0C\u6682\u4E0D\u53EF\u751F\u56FE"),
        h4(Button, { variant: "quiet", size: "sm", onClick: onOpenChecklist }, "\u67E5\u770B\u68C0\u67E5\u6E05\u5355")
      ) : null,
      draft.kind === "video" ? h4(
        "div",
        { className: "wa-frame-strip", "aria-label": "\u89C6\u9891\u9996\u5E27" },
        draft.inputAsset ? h4(
          React43.Fragment,
          null,
          h4(
            "div",
            { className: "wa-frame-thumb" },
            h4(DecodedImage, {
              src: mediaUrl(draft.inputAsset.id, draft.inputAsset.has_thumb ? "thumb" : "file"),
              alt: "\u5DF2\u9009\u9996\u5E27"
            })
          ),
          h4(
            "div",
            { className: "wa-frame-info" },
            h4("span", { className: "wa-frame-title" }, "\u5DF2\u9009\u9996\u5E27\u56FE\u7247"),
            h4("span", { className: "wa-frame-sub" }, "".concat(draft.inputAsset.width, "\xD7").concat(draft.inputAsset.height))
          ),
          h4(
            "div",
            { className: "wa-frame-actions" },
            h4(FirstFramePicker, {
              imageAssets,
              selectedId: draft.inputAsset.id,
              onPick: (asset) => {
                setFieldError(""), onPatch({ inputAsset: asset });
              },
              disabled: importing
            }),
            h4(Button, {
              variant: "secondary",
              size: "sm",
              busy: importing,
              onClick: () => fileInputRef.current?.click()
            }, h4(UploadIcon, { size: 14 }), "\u66F4\u6362\u56FE\u7247"),
            h4(IconButton, {
              label: "\u79FB\u9664\u9996\u5E27",
              size: "xs",
              onClick: () => onPatch({ inputAsset: null })
            }, h4(CloseIcon, { size: 14 }))
          )
        ) : h4(
          React43.Fragment,
          null,
          h4(
            "div",
            { className: "wa-frame-info" },
            h4("span", { className: "wa-frame-title" }, importing ? "\u6B63\u5728\u5BFC\u5165\u9996\u5E27\u56FE\u7247" : "\u9009\u62E9\u89C6\u9891\u9996\u5E27"),
            h4("span", { className: "wa-frame-sub" }, "\u53EF\u4ECE\u6210\u54C1\u5E93\u6311\u9009\u3001\u70B9\u51FB\u5BFC\u5165\uFF0C\u6216\u76F4\u63A5\u62D6\u62FD\u7C98\u8D34 PNG / JPG / WebP")
          ),
          h4(
            "div",
            { className: "wa-frame-actions" },
            h4(FirstFramePicker, {
              imageAssets,
              selectedId: null,
              onPick: (asset) => {
                setFieldError(""), onPatch({ inputAsset: asset });
              },
              disabled: importing
            }),
            h4(Button, {
              variant: "secondary",
              size: "sm",
              busy: importing,
              onClick: () => fileInputRef.current?.click()
            }, h4(UploadIcon, { size: 14 }), "\u5BFC\u5165\u56FE\u7247")
          )
        ),
        h4("input", {
          ref: fileInputRef,
          type: "file",
          accept: "image/png,image/jpeg,image/webp,image/bmp",
          hidden: !0,
          "aria-label": "\u5BFC\u5165\u9996\u5E27\u56FE\u7247\u6587\u4EF6",
          onChange: (e) => {
            let list = e.currentTarget.files;
            list?.length && handleFiles(list), e.currentTarget.value = "";
          }
        })
      ) : null,
      h4(
        "div",
        { className: "wa-prompt-box" },
        h4(FieldErrorBubble, { id: "wa-composer-error", message: fieldError }),
        h4("textarea", {
          ref: promptRef,
          className: "wa-prompt-input",
          rows: 2,
          value: draft.prompt,
          placeholder: draft.kind === "video" ? "\u63CF\u8FF0\u9996\u5E27\u753B\u9762\u63A5\u4E0B\u6765\u7684\u52A8\u4F5C\u4E0E\u955C\u5934\u8FD0\u52A8\uFF0C\u6309 Enter \u63D0\u4EA4" : "\u8F93\u5165\u63D0\u793A\u8BCD\u63CF\u8FF0\u60F3\u8981\u7684\u753B\u9762\uFF0C\u6309 Enter \u63D0\u4EA4\uFF08Shift+Enter \u6362\u884C\uFF09",
          "aria-label": "\u63D0\u793A\u8BCD",
          "aria-invalid": fieldError ? "true" : void 0,
          "aria-describedby": fieldError ? "wa-composer-error" : void 0,
          onChange: (e) => {
            fieldError && setFieldError(""), onPatch({ prompt: e.target.value });
          },
          onKeyDown: (e) => {
            e.nativeEvent?.isComposing || e.key === "Enter" && !e.shiftKey && (e.preventDefault(), validateAndSubmit());
          }
        })
      ),
      h4(
        "div",
        { className: "wa-composer-bar" },
        h4(
          "div",
          { className: "wa-segment", role: "radiogroup", "aria-label": "\u751F\u6210\u7C7B\u578B" },
          h4("button", {
            type: "button",
            role: "radio",
            className: "wa-segment-btn",
            "aria-checked": draft.kind === "image",
            onClick: () => {
              setFieldError(""), onPatch({ kind: "image" });
            }
          }, h4(ImageIcon, { size: 14 }), "\u56FE\u7247"),
          h4("button", {
            type: "button",
            role: "radio",
            className: "wa-segment-btn",
            "aria-checked": draft.kind === "video",
            onClick: () => {
              setFieldError(""), onPatch({ kind: "video" });
            }
          }, h4(VideoIcon, { size: 14 }), "\u89C6\u9891")
        ),
        workflows.length > 1 ? h4(WinAigcSelect, {
          label: "\u9009\u62E9\u5DE5\u4F5C\u6D41",
          value: activeWorkflow?.id ?? "",
          options: workflows.map((wf) => ({ value: wf.id, label: wf.name })),
          onValueChange: (workflowId) => onPatch({ workflowId }),
          side: "top"
        }) : activeWorkflow ? h4(
          "span",
          { className: "wa-select-trigger", "aria-label": "\u5F53\u524D\u5DE5\u4F5C\u6D41\uFF1A".concat(activeWorkflow.name) },
          h4("span", { className: "wa-select-value" }, activeWorkflow.name)
        ) : null,
        h4(WinAigcSelect, {
          label: "\u9009\u62E9\u5C3A\u5BF8",
          value: selectedSize.key,
          options: sizePresets.map((p) => ({ value: p.key, label: p.label, note: p.detail })),
          onValueChange: (sizeKey) => onPatch({ sizeKey }),
          side: "top"
        }),
        draft.kind === "image" ? h4(WinAigcSelect, {
          label: "\u751F\u6210\u6570\u91CF",
          value: String(draft.count),
          options: COUNT_OPTIONS,
          onValueChange: (val) => onPatch({ count: Number(val) }),
          side: "top"
        }) : null,
        h4("span", { className: "wa-composer-spacer" }),
        h4(MoreParamsPopover, {
          kind: draft.kind,
          workflow: activeWorkflow,
          availableLoras,
          draft,
          onPatch
        }),
        h4(Button, {
          variant: "primary",
          size: "md",
          busy: submitting,
          disabled: modeBlocked || importing,
          onClick: validateAndSubmit
        }, "\u751F\u6210")
      )
    )
  );
}

// packages/dsh-win-aigc/dsh/ui/env-capsule.js
var React44 = __toESM(require("react"), 1);
var h5 = React44.createElement;
function EnvCapsule({
  status,
  activeJobsCount,
  pausing,
  releasingId,
  checking,
  onTogglePause,
  onReleaseEngine,
  onRunDoctor,
  onShowChecklist
}) {
  let container = usePortalContainer(), [open, setOpen] = React44.useState(!1), info = statusBadgeInfo(status, activeJobsCount), gpu = status?.gpu ?? null, engines = Object.values(status?.engines ?? {}), runningCount = Number(status?.queue?.running ?? 0), isMock = status?.engine_mode === "mock", releasable = engines.find((e) => e.engine_id === "comfyui" && e.available) || engines.find((e) => e.available && e.engine_id !== "mock") || engines[0], usedPct = gpu && gpu.total_mib > 0 ? Math.round(gpu.used_mib / gpu.total_mib * 100) : 0;
  return h5(
    dist_exports2.Root,
    { open, onOpenChange: setOpen },
    h5(
      dist_exports2.Trigger,
      {
        type: "button",
        className: "wa-env-capsule",
        "aria-label": "\u8FD0\u884C\u73AF\u5883\u72B6\u6001\uFF1A".concat(info.text).concat(info.vramText ? "\uFF0C".concat(info.vramText) : "")
      },
      h5(VramRing, { ratio: isMock ? 0.25 : info.ratio, tone: info.tone, size: 15 }),
      h5("span", { className: "wa-env-text" }, info.text),
      info.vramText ? h5("span", { className: "wa-env-vram" }, info.vramText) : null
    ),
    h5(
      dist_exports2.Portal,
      { container },
      h5(
        dist_exports2.Content,
        {
          className: "wa-menu wa-popover-panel wa-env-popover",
          align: "end",
          sideOffset: 8,
          collisionPadding: 12,
          "aria-label": "\u8FD0\u884C\u73AF\u5883\u4E0E\u663E\u5B58\u63A7\u5236"
        },
        h5(
          "div",
          { className: "wa-pop-head" },
          h5("h2", { className: "wa-pop-title" }, "\u672C\u5730\u751F\u6210\u73AF\u5883"),
          h5("span", { className: "wa-pop-val" }, isMock ? "Mock \u6A21\u5F0F" : gpu?.name || "\u663E\u5361\u68C0\u6D4B\u4E2D")
        ),
        gpu ? h5(
          "div",
          { className: "wa-field" },
          h5(
            "div",
            { className: "wa-pop-row" },
            h5("span", { className: "wa-pop-label" }, "\u663E\u5B58\u5360\u7528 ".concat(usedPct, "%")),
            h5("span", { className: "wa-pop-val" }, "\u5269\u4F59 ".concat(formatGb(gpu.free_gb), " / ").concat(formatGb(gpu.total_gb)))
          ),
          h5("div", {
            className: "wa-meter",
            role: "progressbar",
            "aria-label": "\u663E\u5B58\u5360\u7528\u6BD4\u4F8B",
            "aria-valuemin": 0,
            "aria-valuemax": 100,
            "aria-valuenow": usedPct
          }, h5("i", { style: { width: "".concat(usedPct, "%") } }))
        ) : null,
        h5(
          "div",
          { className: "wa-env-engines" },
          engines.length ? engines.map((eng) => h5(
            "div",
            { key: eng.engine_id, className: "wa-env-engine" },
            h5(
              "div",
              { className: "wa-env-engine-info" },
              h5("span", { className: "wa-env-engine-name" }, engineLabel(eng.engine_id) + (eng.version ? " ".concat(eng.version) : "")),
              h5("span", { className: "wa-env-engine-msg" }, eng.message || (eng.available ? "\u5DF2\u8FDE\u63A5" : "\u4E0D\u53EF\u7528"))
            ),
            h5("span", {
              className: "wa-status-dot",
              "data-tone": eng.available ? "ok" : "error",
              role: "img",
              "aria-label": eng.available ? "\u53EF\u7528" : "\u4E0D\u53EF\u7528"
            })
          )) : h5("p", { className: "wa-empty-note" }, "\u6B63\u5728\u8BFB\u53D6\u5F15\u64CE\u72B6\u6001")
        ),
        h5("div", { className: "wa-pop-sep" }),
        h5(
          "div",
          { className: "wa-pop-row" },
          h5("label", { htmlFor: "wa-pause-switch", className: "wa-pop-label" }, "\u6682\u505C\u751F\u6210"),
          h5(ToggleSwitch, {
            id: "wa-pause-switch",
            label: "\u6682\u505C\u751F\u6210",
            checked: !!status?.paused,
            disabled: !status || pausing,
            onCheckedChange: onTogglePause
          })
        ),
        h5(
          "div",
          { className: "wa-env-actions" },
          releasable ? h5(Button, {
            variant: "secondary",
            size: "sm",
            busy: releasingId === releasable.engine_id,
            disabled: runningCount > 0 || !releasable.available,
            onClick: () => onReleaseEngine(releasable.engine_id)
          }, runningCount > 0 ? "\u4EFB\u52A1\u8FD0\u884C\u4E2D\uFF0C\u6682\u4E0D\u53EF\u91CA\u653E" : "\u91CA\u653E\u663E\u5B58") : null,
          h5(Button, {
            variant: "quiet",
            size: "sm",
            busy: checking,
            onClick: () => {
              onRunDoctor(), onShowChecklist?.(), setOpen(!1);
            }
          }, h5(RefreshIconGlyph, { size: 14 }), "\u73AF\u5883\u68C0\u67E5")
        )
      )
    )
  );
}

// packages/dsh-win-aigc/dsh/ui/gallery.js
var React45 = __toESM(require("react"), 1);
var h6 = React45.createElement, { useEffect: useEffect24, useMemo: useMemo12, useRef: useRef23, useState: useState23 } = React45;
function LiveJobCard({ job, width, height, busyId, onCancel, onRetry, onDismissFailed }) {
  let status = job.status, pct = Math.max(0, Math.min(100, Math.round(Number(job.progress) || 0))), params = job.params || {}, dims = params.width && params.height ? "".concat(params.width, "\xD7").concat(params.height) : "", isRunning = status === "running", isQueued = status === "queued", isFailed = status === "failed", isBusy = busyId === job.id, statusText = isRunning ? job.kind === "video" ? "\u89C6\u9891\u751F\u6210\u4E2D" : "\u56FE\u7247\u751F\u6210\u4E2D" : isQueued ? "\u6392\u961F\u4E2D" : "\u751F\u6210\u5931\u8D25";
  return h6(
    "article",
    {
      className: "wa-card wa-card-job",
      "data-job-id": job.id,
      "data-status": status,
      "data-vora-orbit": isRunning ? "on" : void 0,
      style: { width: "".concat(Math.round(width), "px"), height: "".concat(Math.round(height), "px") },
      "aria-label": "".concat(statusText, "\uFF1A").concat(params.prompt || "")
    },
    h6(
      "div",
      { className: "wa-job-head" },
      h6(
        "span",
        { className: "wa-job-state", "data-status": status },
        isRunning ? h6(SpinnerIcon, { className: "wa-spin", size: 15 }) : null,
        isFailed ? h6(AlertIcon, { size: 15 }) : null,
        h6("span", null, statusText)
      ),
      isRunning && pct > 0 ? h6("span", { className: "wa-job-pct" }, "".concat(pct, "%")) : null
    ),
    h6(
      "div",
      { className: "wa-job-center" },
      isRunning || isQueued ? h6("div", {
        className: "wa-meter",
        "data-indeterminate": isRunning && pct <= 0 ? "true" : void 0,
        role: "progressbar",
        "aria-label": "".concat(statusText, "\u8FDB\u5EA6"),
        "aria-valuemin": 0,
        "aria-valuemax": 100,
        "aria-valuenow": isRunning && pct > 0 ? pct : void 0
      }, h6("i", { style: isRunning && pct > 0 ? { width: "".concat(pct, "%") } : void 0 })) : null,
      isQueued && job.queue_reason ? h6("p", { className: "wa-job-reason" }, job.queue_reason) : null,
      isFailed ? h6("p", { className: "wa-job-error" }, job.error_detail || "\u751F\u6210\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5") : null,
      params.prompt ? h6("p", { className: "wa-job-prompt" }, params.prompt) : null
    ),
    h6(
      "div",
      { className: "wa-job-foot" },
      h6("span", { className: "wa-job-meta" }, dims || job.workflow_id || ""),
      h6(
        "div",
        { className: "wa-job-actions" },
        isRunning || isQueued ? h6(Button, { variant: "quiet", size: "sm", busy: isBusy, onClick: () => onCancel(job) }, "\u53D6\u6D88") : null,
        isFailed ? h6(
          React45.Fragment,
          null,
          h6(
            Button,
            { variant: "secondary", size: "sm", busy: isBusy, onClick: () => onRetry(job) },
            h6(RetryIcon, { size: 13 }),
            "\u91CD\u8BD5"
          ),
          h6(
            Button,
            { variant: "quiet", size: "sm", onClick: () => onDismissFailed(job.id) },
            h6(CloseIcon, { size: 13 })
          )
        ) : null
      )
    )
  );
}
function AssetCard({ asset, width, height, isTrash, onOpen, onUseForVideo, onDelete, onRestore }) {
  let isVideo = asset.kind === "video", thumbSrc = mediaUrl(asset.id, asset.has_thumb ? "thumb" : "file", { includeDeleted: isTrash }), videoSrc = isVideo ? mediaUrl(asset.id, "file", { includeDeleted: isTrash }) : "", [hovered, setHovered] = useState23(!1), [paused, setPaused] = useState23(!1), [muted, setMuted] = useState23(getSharedMuted), [still, setStill] = useState23(!1), videoRef = useRef23(null), idleRef = useRef23(null);
  useEffect24(() => () => clearTimeout(idleRef.current), []);
  let wake = () => {
    setStill(!1), clearTimeout(idleRef.current), idleRef.current = setTimeout(() => setStill(!0), 2e3);
  }, onEnter = () => {
    setHovered(!0), setPaused(!1), setMuted(getSharedMuted()), isVideo && wake();
  }, onLeave = () => {
    setHovered(!1), setPaused(!1), setStill(!1), clearTimeout(idleRef.current);
    let node = videoRef.current;
    if (node)
      try {
        node.pause(), node.currentTime = 0;
      } catch {
      }
  }, togglePlay = (e) => {
    e.stopPropagation();
    let node = videoRef.current;
    node && (node.paused ? (setPaused(!1), node.play?.().catch(() => {
    })) : (setPaused(!0), node.pause?.()));
  }, toggleMute = (e) => {
    e.stopPropagation();
    let next = !muted;
    setMuted(next), setSharedMuted(next);
  };
  return h6(
    "article",
    {
      className: "wa-card wa-card-asset",
      "data-asset-id": asset.id,
      "data-kind": asset.kind,
      style: { width: "".concat(Math.round(width), "px"), height: "".concat(Math.round(height), "px") },
      onPointerEnter: onEnter,
      onPointerLeave: onLeave,
      onPointerMove: isVideo && hovered ? wake : void 0
    },
    h6(
      "button",
      {
        type: "button",
        className: "wa-card-hit",
        "aria-label": "".concat(isVideo ? "\u67E5\u770B\u89C6\u9891" : "\u67E5\u770B\u56FE\u7247").concat(asset.prompt ? "\uFF1A".concat(asset.prompt.slice(0, 48)) : ""),
        onClick: () => onOpen(asset)
      },
      h6(
        "div",
        { className: "wa-card-media" },
        h6(DecodedImage, { src: thumbSrc, alt: asset.prompt || (isVideo ? "\u751F\u6210\u7684\u89C6\u9891\u5C01\u9762" : "\u751F\u6210\u7684\u56FE\u7247") }),
        isVideo && hovered ? h6("video", {
          ref: videoRef,
          className: "wa-card-video-preview",
          src: videoSrc,
          autoPlay: !paused,
          loop: !0,
          muted,
          playsInline: !0,
          preload: "metadata"
        }) : null
      ),
      !isVideo && asset.prompt ? h6(
        "div",
        { className: "wa-card-caption" },
        h6("span", { className: "wa-card-caption-text" }, asset.prompt)
      ) : null
    ),
    // U-109: Top-edge badges & quick actions
    h6(
      "div",
      { className: "wa-card-top-badges" },
      isVideo ? h6(
        "span",
        { className: "wa-card-badge" },
        h6(VideoIcon, { size: 12 }),
        asset.duration_ms ? formatDuration(asset.duration_ms) : "\u89C6\u9891"
      ) : asset.origin === "imported" ? h6("span", { className: "wa-card-badge" }, "\u5BFC\u5165") : null,
      h6(
        "div",
        { className: "wa-card-hover-actions" },
        !isTrash && !isVideo ? h6("button", {
          type: "button",
          className: "wa-card-pill-btn",
          onClick: (e) => {
            e.stopPropagation(), onUseForVideo(asset);
          }
        }, h6(VideoIcon, { size: 13 }), "\u751F\u6210\u89C6\u9891") : null,
        isTrash ? h6("button", {
          type: "button",
          className: "wa-card-pill-btn",
          onClick: (e) => {
            e.stopPropagation(), onRestore(asset);
          }
        }, "\u6062\u590D") : h6("button", {
          type: "button",
          className: "wa-card-pill-btn",
          "aria-label": "\u79FB\u5165\u56DE\u6536\u7AD9",
          onClick: (e) => {
            e.stopPropagation(), onDelete(asset);
          }
        }, h6(TrashIcon, { size: 13 }))
      )
    ),
    // U-110: Video card bottom-right hover pause/mute circles
    isVideo && hovered ? h6(
      "div",
      { className: "wa-card-video-controls", "data-still": still ? "true" : void 0 },
      h6("button", {
        type: "button",
        className: "wa-card-circle-btn",
        "aria-label": paused ? "\u64AD\u653E\u9884\u89C8" : "\u6682\u505C\u9884\u89C8",
        onClick: togglePlay
      }, paused ? h6(PlayGlyph, { size: 13 }) : h6(PauseGlyph, { size: 13 })),
      h6("button", {
        type: "button",
        className: "wa-card-circle-btn",
        "aria-label": muted ? "\u6253\u5F00\u58F0\u97F3" : "\u9759\u97F3",
        onClick: toggleMute
      }, muted ? h6(VolumeOffGlyph, { size: 13 }) : h6(VolumeOnGlyph, { size: 13 }))
    ) : null
  );
}
function Gallery({
  jobs,
  assets,
  loading,
  loadingMore,
  hasMore,
  isTrash,
  kindFilter,
  query,
  busyJobId,
  onCancelJob,
  onRetryJob,
  onDismissJob,
  onOpenAsset,
  onUseForVideo,
  onDeleteAsset,
  onRestoreAsset,
  onLoadMore,
  onClearFilters
}) {
  let scrollRef = useRef23(null), [innerWidth, setInnerWidth] = useState23(960);
  useEffect24(() => {
    let node = scrollRef.current;
    if (!node) return;
    let measure = () => {
      let rect = node.getBoundingClientRect(), style = typeof getComputedStyle == "function" ? getComputedStyle(node) : null, padL = parseFloat(style?.paddingLeft || "20") || 20, padR = parseFloat(style?.paddingRight || "20") || 20, w = Math.max(240, rect.width - padL - padR);
      rect.width > 0 && setInnerWidth(w);
    };
    if (measure(), typeof ResizeObserver < "u") {
      let obs = new ResizeObserver(measure);
      return obs.observe(node), () => obs.disconnect();
    }
  }, []);
  let entries = useMemo12(() => {
    let list = [];
    if (!isTrash && !query)
      for (let job of jobs)
        kindFilter && kindFilter !== "all" && job.kind !== kindFilter || list.push({ type: "job", id: "job:".concat(job.id), job, width: job.params?.width, height: job.params?.height });
    for (let asset of assets)
      list.push({ type: "asset", id: "asset:".concat(asset.id), asset, width: asset.width, height: asset.height });
    return list;
  }, [jobs, assets, isTrash, kindFilter, query]), rows = useMemo12(
    () => computeJustifiedRows(entries, innerWidth, { targetHeight: 256, maxRowHeight: 320, gap: 12 }),
    [entries, innerWidth]
  ), hasFilters = !!(query || kindFilter && kindFilter !== "all");
  return h6(
    "div",
    {
      ref: scrollRef,
      className: "wa-gallery-scroll",
      "data-no-composer": isTrash ? "true" : void 0,
      "aria-busy": loading || void 0
    },
    entries.length > 0 ? h6(
      React45.Fragment,
      null,
      h6(
        "div",
        { className: "wa-gallery-rows", role: "list", "aria-label": isTrash ? "\u56DE\u6536\u7AD9\u6210\u54C1" : "\u672C\u5730\u751F\u6210\u753B\u5ECA" },
        rows.map((row, rIdx) => h6(
          "div",
          { key: rIdx, className: "wa-gallery-row", role: "listitem" },
          row.cards.map(({ item, width, height }) => item.type === "job" ? h6(LiveJobCard, {
            key: item.id,
            job: item.job,
            width,
            height,
            busyId: busyJobId,
            onCancel: onCancelJob,
            onRetry: onRetryJob,
            onDismissFailed: onDismissJob
          }) : h6(AssetCard, {
            key: item.id,
            asset: item.asset,
            width,
            height,
            isTrash,
            onOpen: onOpenAsset,
            onUseForVideo,
            onDelete: onDeleteAsset,
            onRestore: onRestoreAsset
          }))
        ))
      ),
      hasMore ? h6(
        "div",
        { className: "wa-load-more" },
        h6(Button, { variant: "secondary", size: "md", busy: loadingMore, onClick: onLoadMore }, "\u52A0\u8F7D\u66F4\u591A")
      ) : null
    ) : loading ? h6("div", { className: "wa-empty" }, h6(SpinnerIcon, { className: "wa-spin", size: 22 })) : h6(
      "div",
      { className: "wa-empty" },
      h6(
        "p",
        { className: "wa-empty-text" },
        isTrash ? "\u56DE\u6536\u7AD9\u91CC\u8FD8\u6CA1\u6709\u5DF2\u5220\u9664\u7684\u6210\u54C1" : hasFilters ? "\u6CA1\u6709\u7B26\u5408\u5F53\u524D\u7B5B\u9009\u6216\u641C\u7D22\u6761\u4EF6\u7684\u6210\u54C1" : "\u8FD8\u6CA1\u6709\u6210\u54C1\uFF0C\u5728\u4E0B\u65B9\u8F93\u5165\u63D0\u793A\u8BCD\u5F00\u59CB\u751F\u6210"
      ),
      !isTrash && hasFilters ? h6(Button, { variant: "secondary", size: "sm", onClick: onClearFilters }, "\u6E05\u9664\u7B5B\u9009") : null
    )
  );
}

// packages/dsh-win-aigc/dsh/ui/viewer.js
var React46 = __toESM(require("react"), 1);
var h7 = React46.createElement, { useEffect: useEffect25, useState: useState24 } = React46;
function AssetViewer({
  asset,
  detail,
  loadingDetail,
  isTrash,
  workflows,
  hasPrev,
  hasNext,
  acting,
  onPrev,
  onNext,
  onClose,
  onRerunNewSeed,
  onUseSameParams,
  onUseForVideo,
  onReveal,
  onDelete,
  onRestore,
  onCopyPrompt,
  onJumpToAssetId
}) {
  let [promptOpen, setPromptOpen] = useState24(!0), viewerRef = React46.useRef(null);
  useEffect25(() => {
    viewerRef.current?.focus?.({ preventScroll: !0 });
  }, [asset.id]);
  let currentAsset = detail?.asset?.id === asset.id ? detail.asset : asset, job = detail?.asset?.id === asset.id ? detail.job : null, params = job?.params || {}, isVideo = currentAsset.kind === "video", fileUrl = mediaUrl(currentAsset.id, "file", { includeDeleted: isTrash }), thumbUrl = mediaUrl(currentAsset.id, currentAsset.has_thumb ? "thumb" : "file", { includeDeleted: isTrash }), workflowId = job?.workflow_id || currentAsset.workflow_id || "", workflowName = workflows?.find((w) => w.id === workflowId)?.name || workflowId, promptText = params.prompt || currentAsset.prompt || "", elapsed = formatElapsed(job?.started_at, job?.finished_at), loras = Array.isArray(params.loras) ? params.loras : [], inputAssetId = job?.input_asset_id || currentAsset.input_asset_id || null, specs = [];
  return workflowName && specs.push({ label: "\u5DE5\u4F5C\u6D41", value: workflowName, full: !0 }), currentAsset.width && currentAsset.height && specs.push({ label: "\u5C3A\u5BF8", value: "".concat(currentAsset.width, "\xD7").concat(currentAsset.height) }), isVideo && currentAsset.duration_ms && specs.push({ label: "\u65F6\u957F", value: formatDuration(currentAsset.duration_ms) }), params.steps !== void 0 && params.steps !== null && specs.push({ label: "\u6B65\u6570", value: String(params.steps) }), params.cfg !== void 0 && params.cfg !== null && specs.push({ label: "CFG", value: String(params.cfg) }), params.frames !== void 0 && params.frames !== null && specs.push({ label: "\u5E27\u6570", value: "".concat(params.frames) }), params.shift && specs.push({ label: "Shift", value: String(params.shift) }), isVideo && params.audio && specs.push({ label: "\u97F3\u9891", value: params.audio === "none" ? "\u9759\u97F3" : "\u5185\u7F6E\u97F3\u9891" }), params.seed !== void 0 && params.seed !== null && specs.push({ label: "\u79CD\u5B50", value: String(params.seed) }), elapsed && specs.push({ label: "\u8017\u65F6", value: elapsed }), h7(
    "div",
    {
      className: "wa-viewer-scrim",
      onMouseDown: (e) => {
        e.target === e.currentTarget && onClose();
      }
    },
    h7(
      "section",
      {
        ref: viewerRef,
        className: "wa-viewer",
        tabIndex: -1,
        "aria-label": isVideo ? "\u89C6\u9891\u67E5\u770B\u5668" : "\u56FE\u7247\u67E5\u770B\u5668",
        "data-asset-id": currentAsset.id
      },
      h7(
        "div",
        { className: "wa-viewer-media" },
        isVideo ? h7(VideoPlayer, { key: currentAsset.id, src: fileUrl, poster: thumbUrl, title: promptText || "\u751F\u6210\u7684\u89C6\u9891" }) : h7(DecodedImage, { key: currentAsset.id, src: fileUrl, alt: promptText || "\u751F\u6210\u7684\u56FE\u7247" }),
        hasPrev ? h7("button", {
          type: "button",
          className: "wa-viewer-nav wa-viewer-prev",
          "aria-label": "\u4E0A\u4E00\u4E2A\u6210\u54C1",
          onClick: onPrev
        }, h7(ChevronLeftIcon, { size: 18 })) : null,
        hasNext ? h7("button", {
          type: "button",
          className: "wa-viewer-nav wa-viewer-next",
          "aria-label": "\u4E0B\u4E00\u4E2A\u6210\u54C1",
          onClick: onNext
        }, h7(ChevronRightIcon, { size: 18 })) : null
      ),
      h7(
        "aside",
        { className: "wa-viewer-side", "aria-label": "\u6210\u54C1\u53C2\u6570\u4E0E\u64CD\u4F5C" },
        h7(
          "div",
          { className: "wa-viewer-head" },
          h7(
            "div",
            { className: "wa-viewer-head-meta" },
            h7(
              "span",
              { className: "wa-viewer-kind" },
              isVideo ? "\u89C6\u9891\u6210\u54C1" : currentAsset.origin === "imported" ? "\u5BFC\u5165\u56FE\u7247" : "\u56FE\u7247\u6210\u54C1"
            ),
            currentAsset.created_at ? h7("span", { className: "wa-viewer-time" }, formatTime(currentAsset.created_at)) : null
          ),
          h7(IconButton, { label: "\u5173\u95ED\u67E5\u770B\u5668", keys: "Esc", size: "sm", onClick: onClose }, h7(CloseIcon))
        ),
        h7(
          "div",
          { className: "wa-viewer-scroll", "aria-busy": loadingDetail || void 0 },
          specs.length ? h7(
            "div",
            { className: "wa-spec-grid", "aria-label": "\u751F\u6210\u53C2\u6570" },
            specs.map((spec, idx) => h7(
              "div",
              {
                key: idx,
                className: "wa-spec-cell",
                "data-span": spec.full ? "full" : void 0
              },
              h7("span", { className: "wa-spec-label" }, spec.label),
              h7("span", { className: "wa-spec-value", title: spec.value }, spec.value)
            ))
          ) : null,
          loras.length ? h7(
            "div",
            { className: "wa-field" },
            h7("span", { className: "wa-field-label" }, "LoRA"),
            h7(
              "div",
              { className: "wa-tags" },
              loras.map((item, idx) => h7("span", { key: idx, className: "wa-tag" }, "".concat(item.name, " \xD7 ").concat(item.weight)))
            )
          ) : null,
          inputAssetId ? h7(
            "div",
            { className: "wa-field" },
            h7("span", { className: "wa-field-label" }, "\u6765\u6E90\u9996\u5E27"),
            h7(
              "button",
              {
                type: "button",
                className: "wa-source-frame",
                onClick: () => onJumpToAssetId?.(inputAssetId)
              },
              h7(
                "div",
                { className: "wa-frame-thumb" },
                h7(DecodedImage, { src: mediaUrl(inputAssetId, "thumb"), alt: "\u9996\u5E27\u7F29\u7565\u56FE" })
              ),
              h7(
                "div",
                { className: "wa-frame-info" },
                h7("span", { className: "wa-frame-title" }, "\u67E5\u770B\u9996\u5E27\u56FE\u7247"),
                h7("span", { className: "wa-frame-sub" }, inputAssetId)
              )
            )
          ) : null,
          promptText ? h7(
            "div",
            { className: "wa-prompt-section" },
            h7(
              "button",
              {
                type: "button",
                className: "wa-prompt-toggle",
                "aria-expanded": promptOpen,
                onClick: () => setPromptOpen((v) => !v)
              },
              h7("span", null, promptOpen ? "\u6536\u8D77\u63D0\u793A\u8BCD" : "\u663E\u793A\u63D0\u793A\u8BCD"),
              h7(ChevronDownIcon, {
                className: "wa-chevron",
                style: promptOpen ? { transform: "rotate(180deg)" } : void 0
              })
            ),
            promptOpen ? h7(
              React46.Fragment,
              null,
              h7("p", { className: "wa-prompt-text" }, promptText),
              h7(
                "div",
                { className: "wa-env-actions" },
                h7(
                  Button,
                  { variant: "quiet", size: "sm", onClick: () => onCopyPrompt(promptText) },
                  h7(CopyIcon, { size: 13 }),
                  "\u590D\u5236\u63D0\u793A\u8BCD"
                )
              )
            ) : null
          ) : null
        ),
        h7(
          "div",
          { className: "wa-viewer-foot" },
          isTrash ? h7(
            "div",
            { className: "wa-viewer-actions" },
            h7(
              Button,
              { variant: "primary", size: "md", busy: acting === "restore", onClick: () => onRestore(currentAsset) },
              "\u6062\u590D\u6210\u54C1"
            )
          ) : h7(
            React46.Fragment,
            null,
            job ? h7(
              "div",
              { className: "wa-viewer-actions" },
              h7(Button, {
                variant: "primary",
                size: "md",
                busy: acting === "rerun",
                onClick: () => onRerunNewSeed(currentAsset, job)
              }, h7(RetryIcon, { size: 15 }), "\u518D\u6765\u4E00\u6B21"),
              h7(Button, {
                variant: "secondary",
                size: "md",
                onClick: () => onUseSameParams(currentAsset, job)
              }, "\u7528\u540C\u6837\u53C2\u6570")
            ) : null,
            h7(
              "div",
              { className: "wa-viewer-actions" },
              isVideo ? null : h7(Button, {
                variant: "secondary",
                size: "sm",
                onClick: () => onUseForVideo(currentAsset)
              }, h7(VideoIcon, { size: 14 }), "\u751F\u6210\u89C6\u9891"),
              h7(Button, {
                variant: "secondary",
                size: "sm",
                busy: acting === "reveal",
                onClick: () => onReveal(currentAsset)
              }, h7(FolderIcon, { size: 14 }), "\u6253\u5F00\u6587\u4EF6\u4F4D\u7F6E"),
              h7(Button, {
                variant: "danger",
                size: "sm",
                busy: acting === "delete",
                onClick: () => onDelete(currentAsset)
              }, h7(TrashIcon, { size: 14 }), "\u5220\u9664")
            )
          )
        )
      )
    )
  );
}

// packages/dsh-win-aigc/dsh/ui/app.js
var h8 = React47.createElement, { useCallback: useCallback14, useEffect: useEffect26, useMemo: useMemo13, useRef: useRef25, useState: useState25 } = React47, FILTER_TABS = [
  ["all", "\u5168\u90E8"],
  ["image", "\u56FE\u7247"],
  ["video", "\u89C6\u9891"]
], INITIAL_DRAFT = {
  kind: "image",
  prompt: "",
  workflowId: "",
  sizeKey: "768x1344",
  count: 1,
  steps: "",
  cfg: "",
  seed: "",
  loras: [],
  frames: 97,
  shift: "7/3",
  audio: "generate",
  inputAsset: null
};
function createWinAigcApp({ call }) {
  return function({ active = !0 }) {
    let [root, setRoot] = useState25(null), [booted, setBooted] = useState25(!1), [unsupportedMessage, setUnsupportedMessage] = useState25(""), [status, setStatus] = useState25(null), [doctor, setDoctor] = useState25(null), [options2, setOptions] = useState25(null), [jobs, setJobs] = useState25([]), [assets, setAssets] = useState25([]), [imagePickerAssets, setImagePickerAssets] = useState25([]), [nextCursor, setNextCursor] = useState25(null), [loadingAssets, setLoadingAssets] = useState25(!1), [loadingMore, setLoadingMore] = useState25(!1), [checkingDoctor, setCheckingDoctor] = useState25(!1), [doctorError, setDoctorError] = useState25(null), [pageError, setPageError] = useState25(null), [manualChecklist, setManualChecklist] = useState25(!1), [kindFilter, setKindFilter] = useState25("all"), [searchInput, setSearchInput] = useState25(""), [debouncedQuery, setDebouncedQuery] = useState25(""), [isTrash, setIsTrash] = useState25(!1), [draft, setDraft] = useState25(INITIAL_DRAFT), [submitting, setSubmitting] = useState25(!1), [importing, setImporting] = useState25(!1), [busyJobId, setBusyJobId] = useState25(""), [pausing, setPausing] = useState25(!1), [releasingId, setReleasingId] = useState25(""), [dismissedJobIds, setDismissedJobIds] = useState25(() => /* @__PURE__ */ new Set()), [viewerAsset, setViewerAsset] = useState25(null), [viewerDetail, setViewerDetail] = useState25(null), [loadingDetail, setLoadingDetail] = useState25(!1), [viewerActing, setViewerActing] = useState25(""), toast = useToast(), promptRef = useRef25(null), searchRef = useRef25(null), viewerOpenerRef = useRef25(null), sessionStartSec = useRef25(Math.floor(Date.now() / 1e3)), lastJobPollTime = useRef25(null), knownSucceededIds = useRef25(/* @__PURE__ */ new Set()), assetsReqSeq = useRef25(0), assetsControllerRef = useRef25(null), patchDraft = useCallback14((patch) => {
      setDraft((prev) => ({ ...prev, ...patch }));
    }, []);
    useEffect26(() => {
      let timer = setTimeout(() => setDebouncedQuery(searchInput.trim()), 240);
      return () => clearTimeout(timer);
    }, [searchInput]);
    let loadAssets = useCallback14(async ({ cursor = null, append = !1, kind = kindFilter, q = debouncedQuery, trash = isTrash } = {}, externalSignal) => {
      let seq = ++assetsReqSeq.current;
      externalSignal || (assetsControllerRef.current?.abort(), assetsControllerRef.current = new AbortController());
      let signal = externalSignal || assetsControllerRef.current.signal;
      append ? setLoadingMore(!0) : setLoadingAssets(!0);
      try {
        let params = {
          limit: 40,
          deleted: trash ? "only" : "exclude"
        };
        !trash && kind && kind !== "all" && (params.kind = kind), q && (params.q = q), cursor && (params.cursor = cursor);
        let res = await call("assets/list", params, signal);
        if (seq !== assetsReqSeq.current) return;
        let items = Array.isArray(res?.items) ? res.items : [];
        if (setAssets((prev) => {
          if (!append) return items;
          let seen = new Set(prev.map((a) => a.id));
          return [...prev, ...items.filter((a) => !seen.has(a.id))];
        }), setNextCursor(res?.next_cursor ?? null), !trash && !q && (kind === "all" || kind === "image")) {
          let imgs = items.filter((a) => a.kind === "image");
          setImagePickerAssets((prev) => {
            if (!append) return imgs;
            let seen = new Set(prev.map((a) => a.id));
            return [...prev, ...imgs.filter((a) => !seen.has(a.id))];
          });
        }
        setPageError(null);
      } catch (err) {
        !isAbort(err) && seq === assetsReqSeq.current && setPageError(err);
      } finally {
        seq === assetsReqSeq.current && (setLoadingAssets(!1), setLoadingMore(!1));
      }
    }, [call, kindFilter, debouncedQuery, isTrash]), loadPickerImages = useCallback14(async (signal) => {
      try {
        let res = await call("assets/list", { kind: "image", deleted: "exclude", limit: 24 }, signal);
        Array.isArray(res?.items) && setImagePickerAssets(res.items);
      } catch {
      }
    }, [call]), runDoctorCheck = useCallback14(async (signal, { autoEnter = !0 } = {}) => {
      setCheckingDoctor(!0), setDoctorError(null);
      try {
        let [st, doc] = await Promise.all([
          call("status/get", {}, signal),
          call("doctor/run", {}, signal)
        ]);
        if (setStatus(st), setDoctor(doc), doc?.ok) {
          let [opt, jobRes] = await Promise.all([
            call("options/get", {}, signal).catch(() => null),
            call("jobs/list", { limit: 60 }, signal).catch(() => null)
          ]);
          if (opt && setOptions(opt), jobRes?.jobs) {
            for (let j of jobRes.jobs)
              j.status === "succeeded" && knownSucceededIds.current.add(j.id);
            setJobs(jobRes.jobs), typeof jobRes.server_time == "number" && (lastJobPollTime.current = jobRes.server_time);
          }
          autoEnter && setManualChecklist(!1);
        }
        return doc;
      } catch (err) {
        return isAbort(err) ? null : err.code === "unsupported_platform" ? (setUnsupportedMessage(err.message || "\u672C\u5730\u751F\u6210\u9700\u8981 Windows \u7CFB\u7EDF\u4E0E NVIDIA \u663E\u5361"), null) : (setDoctorError(err), null);
      } finally {
        setCheckingDoctor(!1), setBooted(!0);
      }
    }, [call]);
    useEffect26(() => {
      let controller = new AbortController();
      return runDoctorCheck(controller.signal, { autoEnter: !0 }), () => {
        controller.abort(), assetsControllerRef.current?.abort();
      };
    }, [runDoctorCheck]);
    let doctorBlocked = !!(doctor && !doctor.ok) || booted && !doctor && !!doctorError, showChecklist = !unsupportedMessage && (doctorBlocked || manualChecklist), galleryReady = booted && !unsupportedMessage && !doctorBlocked;
    useEffect26(() => {
      if (!galleryReady) return;
      let controller = new AbortController();
      return loadAssets({ cursor: null, append: !1, kind: kindFilter, q: debouncedQuery, trash: isTrash }, controller.signal), () => controller.abort();
    }, [galleryReady, kindFilter, debouncedQuery, isTrash, loadAssets]), useEffect26(() => {
      if (!galleryReady || draft.kind !== "video" || imagePickerAssets.length > 0) return;
      let controller = new AbortController();
      return loadPickerImages(controller.signal), () => controller.abort();
    }, [galleryReady, draft.kind, imagePickerAssets.length, loadPickerImages]);
    let visibleJobs = useMemo13(() => {
      let recentFloor = sessionStartSec.current - 600, failedCount = 0;
      return jobs.filter((job) => job.status === "queued" || job.status === "running" ? !0 : job.status === "failed" && !dismissedJobIds.has(job.id) && Number(job.updated_at || job.finished_at || job.created_at || 0) >= recentFloor && failedCount < 8 ? (failedCount += 1, !0) : !1);
    }, [jobs, dismissedJobIds]), activeJobsCount = useMemo13(
      () => jobs.filter((j) => j.status === "queued" || j.status === "running").length,
      [jobs]
    ), pollNow = useCallback14(async (signal) => {
      if (galleryReady)
        try {
          let jobParams = lastJobPollTime.current !== null ? { since: Math.max(0, lastJobPollTime.current - 1), limit: 60 } : { limit: 60 }, [st, jobRes] = await Promise.all([
            call("status/get", {}, signal),
            call("jobs/list", jobParams, signal)
          ]);
          setStatus(st);
          let incoming = Array.isArray(jobRes?.jobs) ? jobRes.jobs : [];
          typeof jobRes?.server_time == "number" && (lastJobPollTime.current = jobRes.server_time);
          let newlySucceeded = !1;
          for (let j of incoming)
            j.status === "succeeded" && !knownSucceededIds.current.has(j.id) && (knownSucceededIds.current.add(j.id), newlySucceeded = !0);
          incoming.length && setJobs((prev) => mergeJobs(prev, incoming)), newlySucceeded && loadAssets({ cursor: null, append: !1, kind: kindFilter, q: debouncedQuery, trash: isTrash });
        } catch (err) {
          !isAbort(err) && err.code === "unsupported_platform" && setUnsupportedMessage(err.message);
        }
    }, [galleryReady, call, loadAssets, kindFilter, debouncedQuery, isTrash]);
    useEffect26(() => {
      if (!galleryReady || !active || showChecklist) return;
      let disposed = !1, timer = null, controller = null, schedule = () => {
        if (disposed || typeof document < "u" && document.visibilityState === "hidden") return;
        let interval = activeJobsCount > 0 ? 1e3 : 5e3;
        timer = setTimeout(async () => {
          controller = new AbortController(), await pollNow(controller.signal), schedule();
        }, interval);
      }, wake = () => {
        disposed || typeof document < "u" && document.visibilityState === "hidden" || (clearTimeout(timer), controller?.abort(), controller = new AbortController(), pollNow(controller.signal).finally(schedule));
      };
      schedule();
      let onVisibility = () => {
        document.visibilityState === "visible" ? wake() : (clearTimeout(timer), controller?.abort());
      };
      return window.addEventListener("focus", wake), document.addEventListener("visibilitychange", onVisibility), () => {
        disposed = !0, clearTimeout(timer), controller?.abort(), window.removeEventListener("focus", wake), document.removeEventListener("visibilitychange", onVisibility);
      };
    }, [galleryReady, active, showChecklist, activeJobsCount, pollNow]), useEffect26(() => {
      if (!viewerAsset?.id) {
        setViewerDetail(null);
        return;
      }
      let controller = new AbortController();
      return setLoadingDetail(!0), call("assets/get", { id: viewerAsset.id, include_deleted: isTrash }, controller.signal).then((res) => {
        controller.signal.aborted || setViewerDetail(res);
      }).catch(() => {
      }).finally(() => {
        controller.signal.aborted || setLoadingDetail(!1);
      }), () => controller.abort();
    }, [viewerAsset?.id, isTrash, call]);
    let handleImportImage = useCallback14(async (payload) => {
      setImporting(!0);
      try {
        let asset = (await call("assets/import", payload))?.asset || null;
        return asset && (setImagePickerAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]), !isTrash && (kindFilter === "all" || kindFilter === "image") && !debouncedQuery && setAssets((prev) => [asset, ...prev.filter((a) => a.id !== asset.id)]), toast.show("\u9996\u5E27\u56FE\u7247\u5DF2\u5BFC\u5165")), asset;
      } finally {
        setImporting(!1);
      }
    }, [call, isTrash, kindFilter, debouncedQuery, toast]), handleSubmitJob = useCallback14(async (payload) => {
      setSubmitting(!0);
      try {
        let res = await call("jobs/submit", {
          request_id: generateRequestId("ui"),
          ...payload
        }), submitted = Array.isArray(res?.jobs) ? res.jobs : [];
        submitted.length && setJobs((prev) => mergeJobs(prev, submitted)), patchDraft({ prompt: "" }), status?.paused ? toast.show("\u4EFB\u52A1\u5DF2\u52A0\u5165\u961F\u5217\uFF0C\u5F53\u524D\u5904\u4E8E\u6682\u505C\u72B6\u6001") : submitted.length > 1 && toast.show("\u5DF2\u63D0\u4EA4 ".concat(submitted.length, " \u5F20\u751F\u56FE\u4EFB\u52A1")), pollNow();
      } catch (err) {
        toast.show(err.message || "\u63D0\u4EA4\u751F\u6210\u4EFB\u52A1\u5931\u8D25", { tone: "error" });
      } finally {
        setSubmitting(!1);
      }
    }, [call, patchDraft, status?.paused, toast, pollNow]), handleCancelJob = useCallback14(async (job) => {
      setBusyJobId(job.id);
      try {
        let res = await call("jobs/cancel", { id: job.id });
        res?.job && setJobs((prev) => mergeJobs(prev, [res.job])), toast.show("\u4EFB\u52A1\u5DF2\u53D6\u6D88"), pollNow();
      } catch (err) {
        toast.show(err.message || "\u53D6\u6D88\u4EFB\u52A1\u5931\u8D25", { tone: "error" });
      } finally {
        setBusyJobId("");
      }
    }, [call, toast, pollNow]), handleRetryJob = useCallback14(async (job) => {
      setBusyJobId(job.id);
      try {
        let res = await call("jobs/retry", { id: job.id, request_id: generateRequestId("retry"), new_seed: !1 }), nextJobs = Array.isArray(res?.jobs) ? res.jobs : res?.job ? [res.job] : [];
        nextJobs.length && setJobs((prev) => mergeJobs(prev, nextJobs)), setDismissedJobIds((prev) => /* @__PURE__ */ new Set([...prev, job.id])), toast.show("\u5DF2\u91CD\u65B0\u63D0\u4EA4\u4EFB\u52A1"), pollNow();
      } catch (err) {
        toast.show(err.message || "\u91CD\u8BD5\u4EFB\u52A1\u5931\u8D25", { tone: "error" });
      } finally {
        setBusyJobId("");
      }
    }, [call, toast, pollNow]), handleDismissJob = useCallback14((jobId) => {
      setDismissedJobIds((prev) => /* @__PURE__ */ new Set([...prev, jobId]));
    }, []), handleTogglePause = useCallback14(async (nextPaused) => {
      setPausing(!0);
      try {
        await call(nextPaused ? "queue/pause" : "queue/resume", {});
        let st = await call("status/get", {});
        setStatus(st), toast.show(nextPaused ? "\u5DF2\u6682\u505C\u540E\u7EED\u4EFB\u52A1\uFF0C\u6B63\u5728\u8FD0\u884C\u7684\u4EFB\u52A1\u4F1A\u7167\u5E38\u5B8C\u6210" : "\u5DF2\u6062\u590D\u4EFB\u52A1\u961F\u5217");
      } catch (err) {
        toast.show(err.message || "\u5207\u6362\u961F\u5217\u72B6\u6001\u5931\u8D25", { tone: "error" });
      } finally {
        setPausing(!1);
      }
    }, [call, toast]), handleReleaseEngine = useCallback14(async (engineId) => {
      setReleasingId(engineId);
      try {
        let res = await call("engines/release", { id: engineId }), st = await call("status/get", {});
        setStatus(st), toast.show(res?.message || "\u663E\u5B58\u5DF2\u91CA\u653E");
      } catch (err) {
        toast.show(err.message || "\u91CA\u653E\u663E\u5B58\u5931\u8D25", { tone: "error" });
      } finally {
        setReleasingId("");
      }
    }, [call, toast]), closeViewer = useCallback14(() => {
      setViewerAsset(null), setViewerDetail(null);
      let opener = viewerOpenerRef.current;
      viewerOpenerRef.current = null, opener && opener.isConnected ? opener.focus?.({ preventScroll: !0 }) : root?.focus?.({ preventScroll: !0 });
    }, [root]), openAsset = useCallback14((asset) => {
      viewerOpenerRef.current = document.activeElement, setViewerAsset(asset);
    }, []), handleUseForVideo = useCallback14((asset) => {
      setIsTrash(!1), setViewerAsset(null), patchDraft({ kind: "video", inputAsset: asset }), toast.show("\u5DF2\u9009\u4E3A\u89C6\u9891\u9996\u5E27\uFF0C\u8F93\u5165\u52A8\u4F5C\u63D0\u793A\u8BCD\u5373\u53EF\u751F\u6210"), requestAnimationFrame(() => promptRef.current?.focus?.());
    }, [patchDraft, toast]), handleRerunNewSeed = useCallback14(async (asset, job) => {
      if (!job) return;
      let params = job.params || {}, payload = {
        request_id: generateRequestId("rerun"),
        kind: job.kind,
        prompt: params.prompt || asset.prompt || "",
        count: 1,
        workflow_id: job.workflow_id || void 0,
        width: params.width ?? asset.width,
        height: params.height ?? asset.height
      };
      job.kind === "image" ? (params.steps != null && (payload.steps = params.steps), params.cfg != null && (payload.cfg = params.cfg), params.sampler && (payload.sampler = params.sampler), params.scheduler && (payload.scheduler = params.scheduler), Array.isArray(params.loras) && params.loras.length && (payload.loras = params.loras)) : (payload.input_asset_id = job.input_asset_id || asset.input_asset_id, params.frames != null && (payload.frames = params.frames), params.shift && (payload.shift = params.shift), params.audio && (payload.audio = params.audio)), setViewerActing("rerun");
      try {
        let res = await call("jobs/submit", payload), submitted = Array.isArray(res?.jobs) ? res.jobs : [];
        submitted.length && setJobs((prev) => mergeJobs(prev, submitted)), closeViewer(), toast.show("\u5DF2\u4F7F\u7528\u65B0\u79CD\u5B50\u91CD\u65B0\u751F\u6210"), pollNow();
      } catch (err) {
        toast.show(err.message || "\u91CD\u65B0\u751F\u6210\u5931\u8D25", { tone: "error" });
      } finally {
        setViewerActing("");
      }
    }, [call, closeViewer, toast, pollNow]), handleUseSameParams = useCallback14(async (asset, job) => {
      if (!job) return;
      let params = job.params || {}, wf = (options2?.workflows ?? []).find((w) => w.id === job.workflow_id), presets = sizePresetsForWorkflow(wf), inputAsset = null;
      if (job.kind === "video" && (job.input_asset_id || asset.input_asset_id)) {
        let srcId = job.input_asset_id || asset.input_asset_id;
        if (inputAsset = assets.find((a) => a.id === srcId) || imagePickerAssets.find((a) => a.id === srcId) || null, !inputAsset)
          try {
            inputAsset = (await call("assets/get", { id: srcId }))?.asset || null;
          } catch {
          }
      }
      setIsTrash(!1), closeViewer(), patchDraft({
        kind: job.kind,
        prompt: params.prompt || asset.prompt || "",
        workflowId: job.workflow_id || "",
        sizeKey: findPresetKey(params.width ?? asset.width, params.height ?? asset.height, presets),
        count: 1,
        steps: params.steps != null ? String(params.steps) : "",
        cfg: params.cfg != null ? String(params.cfg) : "",
        seed: params.seed != null ? String(params.seed) : "",
        loras: Array.isArray(params.loras) ? params.loras.map((l) => ({ name: l.name, weight: l.weight })) : [],
        frames: params.frames ?? 97,
        shift: params.shift ?? "7/3",
        audio: params.audio ?? "generate",
        inputAsset
      }), toast.show("\u5DF2\u586B\u5165\u539F\u53C2\u6570\u4E0E\u79CD\u5B50"), requestAnimationFrame(() => promptRef.current?.focus?.());
    }, [options2, assets, imagePickerAssets, call, closeViewer, patchDraft, toast]), handleRevealAsset = useCallback14(async (asset) => {
      setViewerActing("reveal");
      try {
        await call("assets/reveal", { id: asset.id });
      } catch (err) {
        toast.show(err.message || "\u65E0\u6CD5\u6253\u5F00\u6587\u4EF6\u4F4D\u7F6E", { tone: "error" });
      } finally {
        setViewerActing("");
      }
    }, [call, toast]), handleRestoreAsset = useCallback14(async (asset) => {
      setViewerActing("restore");
      try {
        await call("assets/restore", { id: asset.id }), viewerAsset?.id === asset.id && closeViewer(), toast.show("\u5DF2\u6062\u590D\u6210\u54C1"), loadAssets({ cursor: null, append: !1, kind: kindFilter, q: debouncedQuery, trash: isTrash });
      } catch (err) {
        toast.show(err.message || "\u6062\u590D\u6210\u54C1\u5931\u8D25", { tone: "error" });
      } finally {
        setViewerActing("");
      }
    }, [call, viewerAsset?.id, closeViewer, toast, loadAssets, kindFilter, debouncedQuery, isTrash]), handleDeleteAsset = useCallback14(async (asset) => {
      setViewerActing("delete");
      try {
        await call("assets/delete", { id: asset.id }), viewerAsset?.id === asset.id && closeViewer(), setAssets((prev) => prev.filter((a) => a.id !== asset.id)), setImagePickerAssets((prev) => prev.filter((a) => a.id !== asset.id)), draft.inputAsset?.id === asset.id && patchDraft({ inputAsset: null }), toast.show("\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9", {
          undo: () => {
            handleRestoreAsset(asset);
          },
          undoLabel: "\u64A4\u9500"
        });
      } catch (err) {
        toast.show(err.message || "\u5220\u9664\u6210\u54C1\u5931\u8D25", { tone: "error" });
      } finally {
        setViewerActing("");
      }
    }, [call, viewerAsset?.id, closeViewer, draft.inputAsset?.id, patchDraft, toast, handleRestoreAsset]), handleCopyPrompt = useCallback14(async (text) => {
      try {
        navigator.clipboard?.writeText && await navigator.clipboard.writeText(text), toast.show("\u5DF2\u590D\u5236\u63D0\u793A\u8BCD");
      } catch {
        toast.show("\u590D\u5236\u5931\u8D25", { tone: "error" });
      }
    }, [toast]), handleJumpToAssetId = useCallback14(async (assetId) => {
      let existing = assets.find((a) => a.id === assetId);
      if (existing) {
        setViewerAsset(existing);
        return;
      }
      try {
        let res = await call("assets/get", { id: assetId, include_deleted: !0 });
        res?.asset && (setViewerAsset(res.asset), setViewerDetail(res));
      } catch {
        toast.show("\u627E\u4E0D\u5230\u6765\u6E90\u9996\u5E27\u56FE\u7247");
      }
    }, [assets, call, toast]), viewerIndex = viewerAsset ? assets.findIndex((a) => a.id === viewerAsset.id) : -1, hasPrev = viewerIndex > 0, hasNext = viewerIndex >= 0 && viewerIndex < assets.length - 1, stepViewer = useCallback14((delta) => {
      if (viewerIndex < 0) return;
      let target = assets[viewerIndex + delta];
      target && setViewerAsset(target);
    }, [viewerIndex, assets]);
    function onKeyDown(event) {
      if (event.defaultPrevented || event.nativeEvent?.isComposing) return;
      let typing = /^(INPUT|TEXTAREA)$/.test(event.target?.tagName || "");
      if (event.key === "Escape") {
        if (viewerAsset) {
          event.preventDefault(), closeViewer();
          return;
        }
        if (typing) {
          event.target.blur(), event.preventDefault();
          return;
        }
        if (manualChecklist && doctor?.ok) {
          event.preventDefault(), setManualChecklist(!1);
          return;
        }
        isTrash && (event.preventDefault(), setIsTrash(!1));
        return;
      }
      if (!(typing || event.metaKey || event.ctrlKey || event.altKey)) {
        if (viewerAsset) {
          event.key === "ArrowLeft" || event.key === "a" || event.key === "A" ? hasPrev && (event.preventDefault(), stepViewer(-1)) : (event.key === "ArrowRight" || event.key === "d" || event.key === "D") && hasNext && (event.preventDefault(), stepViewer(1));
          return;
        }
        event.key === "/" && galleryReady && !showChecklist && (event.preventDefault(), searchRef.current?.focus());
      }
    }
    return h8(
      "main",
      {
        ref: setRoot,
        className: "dshp-win-aigc",
        tabIndex: -1,
        "data-app-autofocus": !0,
        "aria-label": "\u672C\u5730\u751F\u6210",
        onKeyDown
      },
      h8(
        dist_exports8.Provider,
        { delayDuration: 200 },
        h8(
          PortalContainer.Provider,
          { value: root },
          h8(
            dist_exports6.Root,
            {
              className: "wa-frame",
              value: isTrash ? "all" : kindFilter,
              onValueChange: (val) => {
                setIsTrash(!1), setKindFilter(val);
              }
            },
            h8(
              "header",
              { className: "wa-bar", "data-window-drag": !0, "data-vora-band": !0 },
              h8("h1", { className: "wa-title", "data-vora-band-title": !0 }, "\u672C\u5730\u751F\u6210"),
              galleryReady && !showChecklist ? h8(
                React47.Fragment,
                null,
                h8(
                  dist_exports6.List,
                  { className: "wa-tabs", "aria-label": "\u6210\u54C1\u7B5B\u9009", "data-vora-band-tabs": !0 },
                  FILTER_TABS.map(([val, label]) => h8(dist_exports6.Trigger, { key: val, value: val }, label))
                ),
                h8("span", { className: "wa-spacer" }),
                h8(
                  "div",
                  { className: "wa-bar-tools" },
                  h8(
                    "div",
                    { className: "wa-search" },
                    h8("span", { className: "wa-search-icon" }, h8(SearchIcon)),
                    h8("input", {
                      ref: searchRef,
                      className: "wa-search-input",
                      type: "search",
                      value: searchInput,
                      placeholder: "\u641C\u7D22\u63D0\u793A\u8BCD",
                      "aria-label": "\u641C\u7D22\u63D0\u793A\u8BCD",
                      onChange: (e) => setSearchInput(e.target.value)
                    }),
                    searchInput ? h8("button", {
                      type: "button",
                      className: "wa-search-clear",
                      "aria-label": "\u6E05\u9664\u641C\u7D22",
                      onClick: () => setSearchInput("")
                    }, h8(CloseIcon, { size: 12 })) : null
                  ),
                  h8(IconButton, {
                    label: isTrash ? "\u8FD4\u56DE\u6210\u54C1\u753B\u5ECA" : "\u56DE\u6536\u7AD9",
                    size: "sm",
                    "aria-pressed": isTrash,
                    onClick: () => setIsTrash((v) => !v)
                  }, h8(TrashIcon, { size: 16 })),
                  h8(EnvCapsule, {
                    status,
                    activeJobsCount,
                    pausing,
                    releasingId,
                    checking: checkingDoctor,
                    onTogglePause: handleTogglePause,
                    onReleaseEngine: handleReleaseEngine,
                    onRunDoctor: () => {
                      runDoctorCheck(void 0, { autoEnter: !1 });
                    },
                    onShowChecklist: () => setManualChecklist(!0)
                  })
                )
              ) : h8("span", { className: "wa-spacer" })
            ),
            h8(
              "div",
              { className: "wa-stage", "data-vora-stage-panel": !0 },
              booted ? unsupportedMessage ? h8(UnsupportedPlatformView, { message: unsupportedMessage }) : showChecklist ? h8(ChecklistView, {
                doctor,
                checking: checkingDoctor,
                error: doctorError,
                onRecheck: () => {
                  runDoctorCheck();
                },
                canEnterGallery: !!doctor?.ok,
                onEnterGallery: () => setManualChecklist(!1)
              }) : h8(
                React47.Fragment,
                null,
                pageError ? h8(
                  "div",
                  { className: "wa-alert-strip" },
                  h8(PanelAlert, {
                    message: pageError.message || "\u52A0\u8F7D\u6210\u54C1\u5931\u8D25",
                    actionLabel: "\u91CD\u8BD5",
                    onAction: () => {
                      loadAssets({ cursor: null, append: !1 });
                    },
                    onDismiss: () => setPageError(null)
                  })
                ) : null,
                isTrash ? h8(
                  "div",
                  { className: "wa-trash-banner" },
                  h8("span", null, "\u56DE\u6536\u7AD9\uFF1A\u5DF2\u5220\u9664\u7684\u6210\u54C1\u53EF\u968F\u65F6\u6062\u590D"),
                  h8(Button, { variant: "quiet", size: "sm", onClick: () => setIsTrash(!1) }, "\u8FD4\u56DE\u5168\u90E8")
                ) : null,
                h8(Gallery, {
                  jobs: visibleJobs,
                  assets,
                  loading: loadingAssets && assets.length === 0,
                  loadingMore,
                  hasMore: !!nextCursor,
                  isTrash,
                  kindFilter,
                  query: debouncedQuery,
                  busyJobId,
                  onCancelJob: handleCancelJob,
                  onRetryJob: handleRetryJob,
                  onDismissJob: handleDismissJob,
                  onOpenAsset: openAsset,
                  onUseForVideo: handleUseForVideo,
                  onDeleteAsset: handleDeleteAsset,
                  onRestoreAsset: handleRestoreAsset,
                  onLoadMore: () => {
                    loadAssets({ cursor: nextCursor, append: !0 });
                  },
                  onClearFilters: () => {
                    setKindFilter("all"), setSearchInput("");
                  }
                }),
                isTrash ? null : h8(Composer, {
                  draft,
                  onPatch: patchDraft,
                  options: options2,
                  capabilities: doctor?.capabilities,
                  imageAssets: imagePickerAssets,
                  submitting,
                  importing,
                  promptRef,
                  onImportImage: handleImportImage,
                  onSubmit: handleSubmitJob,
                  onOpenChecklist: () => setManualChecklist(!0)
                })
              ) : h8(
                "div",
                { className: "wa-center-view", "aria-busy": !0 },
                h8(
                  "div",
                  { className: "wa-empty" },
                  h8("p", { className: "wa-empty-text" }, "\u6B63\u5728\u8FDE\u63A5\u672C\u5730\u751F\u6210\u73AF\u5883")
                )
              ),
              viewerAsset ? h8(AssetViewer, {
                asset: viewerAsset,
                detail: viewerDetail,
                loadingDetail,
                isTrash,
                workflows: options2?.workflows ?? [],
                hasPrev,
                hasNext,
                acting: viewerActing,
                onPrev: () => stepViewer(-1),
                onNext: () => stepViewer(1),
                onClose: closeViewer,
                onRerunNewSeed: handleRerunNewSeed,
                onUseSameParams: handleUseSameParams,
                onUseForVideo: handleUseForVideo,
                onReveal: handleRevealAsset,
                onDelete: handleDeleteAsset,
                onRestore: handleRestoreAsset,
                onCopyPrompt: handleCopyPrompt,
                onJumpToAssetId: handleJumpToAssetId
              }) : null,
              h8(Toast, { toast })
            )
          )
        )
      )
    );
  };
}

// packages/dsh-win-aigc/dsh/ui/styles.js
var WIN_AIGC_CSS = '\n.dshp-win-aigc{\n  --wa-t1:var(--vora-ink,var(--dsw-alias-label-primary,light-dark(#202020,#eeeeee)));\n  --wa-t2:var(--vora-muted,var(--dsw-alias-label-secondary,light-dark(#646464,#b4b4b4)));\n  --wa-t3:var(--vora-faint,var(--dsw-alias-label-tertiary,light-dark(#8d8d8d,#6e6e6e)));\n  --wa-canvas:var(--vora-canvas,var(--dsw-alias-bg-base,light-dark(#ffffff,#111111)));\n  --wa-surface:var(--vora-surface,var(--dsw-alias-bg-layer-1,light-dark(#f9f9f9,#191919)));\n  --wa-control:var(--vora-control,var(--dsw-alias-bg-layer-2,light-dark(#f0f0f0,#222222)));\n  --wa-hover:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover,light-dark(#e8e8e8,#2a2a2a)));\n  --wa-elevate:var(--vora-elevate,var(--dsw-alias-bg-layer-2,light-dark(#ffffff,#222222)));\n  --wa-selected:var(--vora-selected,var(--dsw-alias-interactive-bg-active,rgba(127,127,127,.14)));\n  --wa-line:var(--vora-line,var(--dsw-alias-border-l1,light-dark(#d9d9d9,#3a3a3a)));\n  --wa-line2:var(--vora-line-strong,var(--dsw-alias-border-l2,light-dark(#8d8d8d,#6e6e6e)));\n  --wa-edge-float:var(--vora-edge-float,var(--dsw-alias-border-l1,light-dark(rgb(0 0 0 / 8%),rgb(255 255 255 / 8%))));\n  --wa-edge-inner:var(--vora-edge-inner,var(--dsw-alias-border-l1,light-dark(rgb(0 0 0 / 6%),rgb(255 255 255 / 6%))));\n  --wa-primary:var(--vora-primary,var(--dsw-alias-button-primary-fill,light-dark(#202020,#eeeeee)));\n  --wa-primary-hover:var(--vora-primary-hover,var(--dsw-alias-button-primary-hover,light-dark(#111111,#ffffff)));\n  --wa-on-primary:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted,light-dark(#ffffff,#111111)));\n  --wa-accent:var(--vora-accent,var(--dsw-alias-state-business-primary,light-dark(#4b6581,#c3d0de)));\n  --wa-on-accent:var(--vora-on-accent,var(--dsw-alias-label-primary-inverted,light-dark(#ffffff,#111111)));\n  --wa-accent-soft:var(--vora-accent-soft,color-mix(in srgb,var(--wa-accent) 14%,transparent));\n  --wa-link:var(--vora-accent-text,var(--dsw-alias-link,light-dark(#445b74,#bdcbdb)));\n  --wa-error:var(--vora-error,var(--dsw-alias-state-error-primary,light-dark(#ce2c31,#ff9592)));\n  --wa-error-soft:var(--vora-error-soft,color-mix(in srgb,var(--wa-error) 12%,transparent));\n  --wa-ok:var(--vora-success,var(--dsw-alias-state-success-primary,light-dark(#218358,#3dd68c)));\n  --wa-ok-soft:var(--vora-success-soft,color-mix(in srgb,var(--wa-ok) 12%,transparent));\n  --wa-warn:var(--vora-warning,var(--dsw-alias-state-warn-primary,light-dark(#ab6400,#ffca16)));\n  --wa-warn-soft:var(--vora-warning-soft,color-mix(in srgb,var(--wa-warn) 14%,transparent));\n  --wa-frame:var(--vora-frame,#111111);\n  --wa-on-media:var(--vora-on-media,#ffffff);\n  --wa-glass-thin:var(--vora-glass-thin,var(--wa-surface));\n  --wa-glass-thin-filter:var(--vora-glass-thin-filter,none);\n  --wa-glass-panel:var(--vora-glass-panel,var(--dsw-specific-menu,var(--wa-elevate)));\n  --wa-glass-panel-filter:var(--vora-glass-panel-filter,var(--dsw-menu-backdrop-filter,none));\n  --wa-glass-shadow:var(--vora-glass-shadow,var(--dsw-elevation-panel,0 8px 28px rgb(0 0 0 / 16%)));\n  --wa-scrim:var(--vora-scrim,var(--dsw-alias-bg-mask-1,rgb(0 0 0 / 40%)));\n  --wa-scrim-filter:var(--vora-scrim-filter,var(--dsw-mask-blur,blur(4px)));\n  --wa-radius-xs:var(--vora-radius-xs,var(--dsw-radius-xs,4px));\n  --wa-radius-sm:var(--vora-radius-sm,var(--dsw-radius-sm,8px));\n  --wa-radius-input:var(--vora-radius-input,var(--dsw-radius-input,10px));\n  --wa-radius-button:var(--vora-radius-button,var(--dsw-radius-md,12px));\n  --wa-radius-card:var(--vora-radius-card,var(--dsw-radius-lg,16px));\n  --wa-radius-composer:var(--vora-radius-composer,var(--dsw-radius-composer,20px));\n  --wa-radius-full:var(--vora-radius-full,9999px);\n  --wa-mono:ui-monospace,"IBM Plex Mono","SF Mono",Consolas,monospace;\n  --wa-layer-sheet:3;--wa-layer-scrim:60;--wa-layer-modal:61;--wa-layer-float:70;\n  --wa-fast:var(--vora-duration-feedback,150ms);\n  --wa-pop-in:var(--vora-pop-in,200ms cubic-bezier(.25,1,.5,1));\n  --wa-pop-out:var(--vora-pop-out,130ms cubic-bezier(.4,0,1,1));\n  --wa-ease-enter:var(--vora-ease-enter,cubic-bezier(.16,1,.3,1));\n  --wa-motion-caret:var(--vora-motion-caret,240ms cubic-bezier(.4,0,.2,1));\n  --wa-motion-press:var(--vora-motion-press,160ms cubic-bezier(.23,1,.32,1));\n  container:winaigc/inline-size;\n  position:relative;display:block;box-sizing:border-box;width:100%;height:100%;min-width:0;min-height:0;overflow:clip;\n  background:transparent;color:var(--wa-t1);\n  font:400 13px/1.5 var(--dsw-font-family,-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei","Segoe UI",sans-serif);\n}\n.dshp-win-aigc *,.dshp-win-aigc *::before,.dshp-win-aigc *::after{box-sizing:border-box}\n.dshp-win-aigc:focus,.dshp-win-aigc :focus,.dshp-win-aigc:focus-visible,.dshp-win-aigc :focus-visible{outline:none}\n:where(.dshp-win-aigc) :where(button){font:inherit;color:inherit;-webkit-tap-highlight-color:transparent}\n:where(.dshp-win-aigc) :where(button:not(:disabled)){cursor:pointer}\n.dshp-win-aigc [hidden]{display:none!important}\n\n.wa-frame{display:flex;flex-direction:column;height:100%;min-height:0;min-width:0}\n\n/* Top band: aligns with host window chrome and Windows caption area (DESIGN.md \xA77.2, KB-294, KB-312). */\n.wa-bar{\n  --wa-bar-gutter:20px;\n  container:wabar/inline-size;\n  gap:10px;\n  min-width:0;\n  padding-inline:max(var(--wa-bar-gutter),var(--dsh-frame-leading-clearance,0px)) var(--wa-bar-gutter);\n}\n.wa-spacer{flex:1 1 0;min-width:4px}\n.wa-bar-tools{display:inline-flex;align-items:center;gap:8px;flex:0 1 auto;min-width:0}\n\n/* Compact topbar search input */\n.wa-search{\n  position:relative;display:inline-flex;align-items:center;\n  width:184px;min-width:96px;max-width:220px;height:28px;\n  border:1px solid var(--wa-line);border-radius:var(--wa-radius-input);\n  background:color-mix(in srgb,var(--wa-t1) 4%,transparent);\n  transition:border-color var(--wa-fast),background-color var(--wa-fast);\n}\n.wa-search:focus-within{border-color:var(--wa-t2);background:var(--wa-surface)}\n.wa-search-icon{position:absolute;left:9px;color:var(--wa-t3);pointer-events:none;display:inline-flex}\n.wa-search-input{\n  width:100%;height:100%;padding:0 24px 0 28px;border:0;background:transparent;\n  color:var(--wa-t1);font:inherit;font-size:12px;min-width:0;\n}\n.wa-search-input::placeholder{color:var(--wa-t3)}\n.wa-search-input::-webkit-search-cancel-button{-webkit-appearance:none;appearance:none}\n.wa-search-clear{\n  position:absolute;right:4px;display:inline-flex;align-items:center;justify-content:center;\n  width:20px;height:20px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--wa-t3);\n}\n.wa-search-clear:hover{background:var(--wa-hover);color:var(--wa-t1)}\n\n/* Environment status capsule (top-right, DESIGN.md \xA74 capsule for compact single-row group) */\n.wa-env-capsule{\n  display:inline-flex;align-items:center;gap:7px;flex:none;\n  height:28px;padding:0 10px 0 8px;\n  border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-full);\n  background:color-mix(in srgb,var(--wa-t1) 5%,transparent);\n  color:var(--wa-t1);font-size:12px;font-weight:500;white-space:nowrap;\n  transition:background-color var(--wa-fast),border-color var(--wa-fast),transform var(--wa-motion-press);\n}\n.wa-env-capsule:hover,.wa-env-capsule[data-state="open"]{background:var(--wa-hover);border-color:var(--wa-line2)}\n.wa-env-capsule:active{transform:scale(.97)}\n.wa-env-vram{color:var(--wa-t2);font-family:var(--wa-mono);font-size:11px;font-variant-numeric:tabular-nums}\n.wa-vram-ring{display:block;flex:none}\n.wa-vram-ring-track{fill:none;stroke:var(--wa-line);stroke-width:2}\n.wa-vram-ring-fill{fill:none;stroke:var(--wa-ok);stroke-width:2;stroke-linecap:round;transition:stroke-dashoffset 320ms var(--wa-ease-enter)}\n.wa-vram-ring[data-tone="accent"] .wa-vram-ring-fill{stroke:var(--wa-accent)}\n.wa-vram-ring[data-tone="warn"] .wa-vram-ring-fill{stroke:var(--wa-warn)}\n.wa-vram-ring[data-tone="error"] .wa-vram-ring-fill{stroke:var(--wa-error)}\n.wa-vram-ring[data-tone="neutral"] .wa-vram-ring-fill{stroke:var(--wa-t3)}\n\n/* Stage panel (DESIGN.md \xA77.2: host styles [data-vora-stage-panel]) */\n.wa-stage{\n  position:relative;flex:1;display:flex;flex-direction:column;min-height:0;min-width:0;overflow:clip;\n}\n.wa-alert-strip{flex:none;padding:12px 20px 0}\n.wa-trash-banner{\n  flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;\n  padding:10px 20px;border-bottom:1px solid var(--wa-edge-inner);\n  font-size:13px;color:var(--wa-t2);\n}\n\n/* Gallery scroll surface */\n.wa-gallery-scroll{\n  flex:1;min-height:0;min-width:0;overflow:auto;overscroll-behavior:contain;\n  display:flex;flex-direction:column;\n  padding:18px 20px 184px;\n}\n.wa-gallery-scroll[data-no-composer="true"]{padding-bottom:36px}\n.wa-gallery-rows{display:flex;flex-direction:column;gap:12px;width:100%;min-width:0}\n.wa-gallery-row{display:flex;align-items:stretch;gap:12px;width:100%;min-width:0}\n\n/* Cards: NO backdrop-filter on list cards (KB-304) */\n.wa-card{\n  position:relative;flex:0 0 auto;min-width:0;overflow:hidden;\n  border-radius:var(--wa-radius-card);\n  border:1px solid var(--wa-edge-inner);\n  background:var(--wa-surface);\n  transition:border-color var(--wa-fast),transform var(--wa-motion-press);\n}\n.wa-card-asset{cursor:pointer}\n.wa-card-asset:hover{border-color:var(--wa-line2)}\n.wa-card-hit{\n  position:relative;display:block;width:100%;height:100%;padding:0;border:0;\n  background:transparent;text-align:left;overflow:hidden;\n}\n.wa-card-media{position:relative;width:100%;height:100%;background:var(--wa-control)}\n.wa-card-video-preview{\n  position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;\n}\n\n/* U-113 DecodedImage */\n.wa-img-wrap{position:relative;width:100%;height:100%;overflow:hidden;background:var(--wa-control)}\n.wa-img-skeleton{\n  position:absolute;inset:0;\n  background:linear-gradient(110deg,var(--wa-control) 25%,var(--wa-hover) 50%,var(--wa-control) 75%);\n  background-size:200% 100%;\n  animation:wa-shimmer 1.6s ease-in-out infinite;\n}\n@keyframes wa-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}\n.wa-img{\n  display:block;width:100%;height:100%;object-fit:cover;\n  opacity:0;transition:opacity 180ms var(--wa-ease-enter);\n}\n.wa-img-wrap[data-ready="true"] .wa-img{opacity:1}\n.wa-img-fallback{\n  position:absolute;inset:0;display:flex;align-items:center;justify-content:center;\n  padding:12px;color:var(--wa-t3);font-size:12px;text-align:center;\n}\n\n/* Card overlays (solid dark translucent scrim, never backdrop-filter per KB-304; U-109 badges on top edge) */\n.wa-card-top-badges{\n  position:absolute;top:8px;left:8px;right:8px;z-index:2;\n  display:flex;align-items:center;justify-content:space-between;gap:6px;\n  pointer-events:none;\n}\n.wa-card-badge{\n  display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;\n  border-radius:var(--wa-radius-full);\n  background:rgb(17 17 17 / 68%);color:var(--wa-on-media);\n  font-size:11px;font-weight:500;font-variant-numeric:tabular-nums;\n}\n.wa-card-hover-actions{\n  display:inline-flex;align-items:center;gap:4px;margin-left:auto;\n  opacity:0;pointer-events:auto;transition:opacity var(--wa-fast);\n}\n.wa-card-asset:hover .wa-card-hover-actions{opacity:1}\n.wa-card-pill-btn{\n  display:inline-flex;align-items:center;gap:4px;height:26px;padding:0 10px;\n  border:0;border-radius:var(--wa-radius-full);\n  background:rgb(17 17 17 / 74%);color:var(--wa-on-media);\n  font-size:12px;font-weight:500;white-space:nowrap;\n  transition:background-color var(--wa-fast),transform var(--wa-motion-press);\n}\n.wa-card-pill-btn:hover{background:rgb(17 17 17 / 90%)}\n.wa-card-pill-btn:active{transform:scale(.96)}\n\n/* U-110 Video card hover mini controls at bottom-right */\n.wa-card-video-controls{\n  position:absolute;right:8px;bottom:8px;z-index:3;\n  display:inline-flex;align-items:center;gap:6px;\n  transition:opacity var(--wa-fast);\n}\n.wa-card-video-controls[data-still="true"]{opacity:0}\n.wa-card-circle-btn{\n  display:inline-flex;align-items:center;justify-content:center;\n  width:28px;height:28px;padding:0;border:0;border-radius:50%;\n  background:rgb(17 17 17 / 72%);color:var(--wa-on-media);\n}\n.wa-card-circle-btn:hover{background:rgb(17 17 17 / 90%)}\n\n.wa-card-caption{\n  position:absolute;left:0;right:0;bottom:0;z-index:1;\n  padding:28px 12px 10px;\n  background:linear-gradient(180deg,transparent,rgb(0 0 0 / 62%));\n  color:var(--wa-on-media);font-size:12px;line-height:1.4;\n  opacity:0;pointer-events:none;transition:opacity var(--wa-fast);\n}\n.wa-card-asset:hover .wa-card-caption{opacity:1}\n.wa-card-caption-text{\n  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;\n  overflow-wrap:anywhere;\n}\n\n/* Live Job Placeholder Card (true aspect ratio, orbit light when running) */\n.wa-card-job{\n  display:flex;flex-direction:column;justify-content:space-between;\n  padding:14px;background:var(--wa-surface);border-color:var(--wa-line);\n}\n.wa-card-job[data-status="running"]{border-color:color-mix(in srgb,var(--wa-accent) 45%,var(--wa-line))}\n.wa-card-job[data-status="failed"]{border-color:color-mix(in srgb,var(--wa-error) 50%,var(--wa-line));background:var(--wa-error-soft)}\n.wa-job-head{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}\n.wa-job-state{\n  display:inline-flex;align-items:center;gap:6px;min-width:0;\n  font-size:12px;font-weight:500;color:var(--wa-t1);\n}\n.wa-job-state[data-status="failed"]{color:var(--wa-error)}\n.wa-job-pct{font-family:var(--wa-mono);font-size:12px;font-variant-numeric:tabular-nums;color:var(--wa-t2)}\n.wa-job-center{display:flex;flex-direction:column;gap:8px;margin:auto 0;padding:8px 0}\n.wa-job-prompt{\n  margin:0;color:var(--wa-t2);font-size:12px;line-height:1.5;\n  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;\n  overflow-wrap:anywhere;\n}\n.wa-job-reason{\n  margin:0;padding:6px 8px;border-radius:var(--wa-radius-sm);\n  background:var(--wa-warn-soft);color:var(--wa-warn);\n  font-size:12px;line-height:1.4;overflow-wrap:anywhere;\n}\n.wa-job-error{\n  margin:0;color:var(--wa-error);font-size:12px;line-height:1.45;overflow-wrap:anywhere;\n}\n.wa-meter{\n  position:relative;display:block;width:100%;height:6px;border-radius:var(--wa-radius-full);\n  overflow:hidden;background:var(--wa-accent-soft);\n}\n.wa-meter>i{\n  display:block;height:100%;width:0;background:var(--wa-accent);border-radius:var(--wa-radius-full);\n  transition:width 260ms var(--wa-ease-enter);\n}\n.wa-meter[data-indeterminate="true"]>i{\n  width:38%;\n  animation:wa-meter-slide 1.5s var(--wa-ease-enter) infinite;\n}\n@keyframes wa-meter-slide{0%{transform:translateX(-100%)}100%{transform:translateX(280%)}}\n.wa-job-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}\n.wa-job-meta{\n  min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\n  color:var(--wa-t3);font-size:11px;font-family:var(--wa-mono);font-variant-numeric:tabular-nums;\n}\n.wa-job-actions{display:inline-flex;align-items:center;gap:6px;flex:none}\n\n.wa-load-more{display:flex;justify-content:center;padding:24px 0 8px}\n\n/* Bottom floating composer dock (DESIGN.md \xA75.1 glass on ::after so nested popovers blur cleanly) */\n.wa-composer-wrap{\n  position:absolute;left:0;right:0;bottom:0;z-index:10;\n  display:flex;justify-content:center;padding:12px 96px 16px;\n  pointer-events:none;\n}\n.wa-composer-wrap:has([aria-expanded="true"]){z-index:20}\n.wa-composer{\n  position:relative;isolation:isolate;pointer-events:auto;\n  width:min(760px,100%);min-width:0;\n  display:flex;flex-direction:column;gap:8px;\n  padding:12px 14px 10px;\n  border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-composer);\n  box-shadow:var(--wa-glass-shadow);\n  transition:border-color var(--wa-fast);\n}\n.wa-composer::after{\n  content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;\n  background:var(--wa-glass-panel);\n  -webkit-backdrop-filter:var(--wa-glass-panel-filter);\n  backdrop-filter:var(--wa-glass-panel-filter);\n}\n.wa-composer[data-drag-over="true"]{border-color:var(--wa-accent)}\n\n.wa-frame-strip{\n  display:flex;align-items:center;gap:10px;flex-wrap:wrap;\n  padding:6px 8px;border:1px solid var(--wa-edge-inner);border-radius:var(--wa-radius-button);\n  background:color-mix(in srgb,var(--wa-t1) 4%,transparent);\n}\n.wa-frame-thumb{\n  width:40px;height:40px;flex:none;border-radius:var(--wa-radius-sm);overflow:hidden;\n  border:1px solid var(--wa-edge-inner);background:var(--wa-control);\n}\n.wa-frame-info{flex:1 1 140px;min-width:0;display:flex;flex-direction:column;gap:2px}\n.wa-frame-title{font-size:12px;font-weight:500;color:var(--wa-t1);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.wa-frame-sub{font-size:11px;color:var(--wa-t3);font-family:var(--wa-mono);font-variant-numeric:tabular-nums}\n.wa-frame-actions{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap}\n\n.wa-prompt-box{position:relative;display:flex;min-width:0}\n.wa-prompt-input{\n  width:100%;min-width:0;min-height:42px;max-height:132px;\n  padding:4px 2px;border:0;background:transparent;color:var(--wa-t1);\n  font:inherit;font-size:14px;line-height:1.5;resize:none;\n}\n.wa-prompt-input::placeholder{color:var(--wa-t3)}\n\n.wa-composer-bar{\n  display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;\n}\n.wa-composer-spacer{flex:1 1 8px}\n\n/* Mode segmented switch inside composer (DESIGN.md \xA76.4) */\n.wa-segment{\n  display:inline-flex;flex:none;gap:2px;height:32px;padding:2px;\n  border-radius:var(--wa-radius-input);\n  background:color-mix(in srgb,var(--wa-t1) 6%,transparent);\n}\n.wa-segment-btn{\n  display:inline-flex;align-items:center;justify-content:center;gap:5px;\n  height:28px;padding:0 10px;border:0;border-radius:var(--wa-radius-sm);\n  background:transparent;color:var(--wa-t2);font-size:12px;font-weight:500;white-space:nowrap;\n  transition:background-color var(--wa-fast),color var(--wa-fast);\n}\n.wa-segment-btn:hover:not(:disabled){color:var(--wa-t1)}\n.wa-segment-btn[aria-checked="true"]{\n  background:color-mix(in srgb,var(--wa-t1) 10%,transparent);color:var(--wa-t1);\n}\n.wa-segment-btn:disabled{opacity:.45;cursor:default}\n\n.wa-mode-hint{\n  padding:6px 10px;border-radius:var(--wa-radius-input);\n  background:var(--wa-warn-soft);color:var(--wa-warn);\n  font-size:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;\n}\n\n/* Buttons (DESIGN.md \xA76.1) */\n.wa-button{\n  position:relative;display:inline-flex;flex:none;align-items:center;justify-content:center;\n  height:32px;padding:0 16px;border:1px solid transparent;border-radius:var(--wa-radius-button);\n  background:transparent;color:var(--wa-t1);font-size:13px;font-weight:500;line-height:1;white-space:nowrap;\n  transition:background-color var(--wa-fast),color var(--wa-fast),border-color var(--wa-fast),transform var(--wa-motion-press);\n}\n.wa-button-label{display:inline-flex;align-items:center;gap:6px}\n.wa-button[data-size="sm"]{height:28px;padding:0 12px;font-size:12px}\n.wa-button[data-size="lg"]{height:36px;padding:0 20px}\n.wa-button[data-variant="primary"]{background:var(--wa-primary);color:var(--wa-on-primary)}\n.wa-button[data-variant="primary"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wa-primary-hover)}\n.wa-button[data-variant="secondary"]{\n  border-color:var(--wa-edge-float);\n  background:color-mix(in srgb,var(--wa-t1) 5%,transparent);\n}\n.wa-button[data-variant="secondary"]:hover:not(:disabled,[aria-busy="true"]){\n  background:var(--wa-hover);border-color:var(--wa-line2);\n}\n.wa-button[data-variant="quiet"]{color:var(--wa-t2);padding:0 10px}\n.wa-button[data-variant="quiet"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wa-hover);color:var(--wa-t1)}\n.wa-button[data-variant="danger"]{border-color:var(--wa-line2);color:var(--wa-error)}\n.wa-button[data-variant="danger"]:hover:not(:disabled,[aria-busy="true"]){background:var(--wa-error-soft);border-color:var(--wa-error)}\n.wa-button:active:not(:disabled,[aria-busy="true"]){transform:scale(.97)}\n.wa-button:disabled{opacity:.4;cursor:default}\n.wa-button[aria-busy="true"]{opacity:1;cursor:progress}\n.wa-button[aria-busy="true"] .wa-button-label{opacity:0}\n.wa-button-spinner{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}\n.wa-spin{animation:wa-spin 1s linear infinite}\n@keyframes wa-spin{to{transform:rotate(360deg)}}\n\n.wa-icon-button{\n  display:inline-flex;flex:none;align-items:center;justify-content:center;\n  width:32px;height:32px;padding:0;border:0;border-radius:var(--wa-radius-button);\n  background:transparent;color:var(--wa-t2);\n  transition:background-color var(--wa-fast),color var(--wa-fast),transform var(--wa-motion-press);\n}\n.wa-icon-button[data-size="sm"]{width:28px;height:28px}\n.wa-icon-button[data-size="xs"]{width:24px;height:24px;border-radius:50%}\n.wa-icon-button:hover:not(:disabled){background:var(--wa-hover);color:var(--wa-t1)}\n.wa-icon-button[aria-pressed="true"]{background:var(--wa-selected);color:var(--wa-t1)}\n.wa-icon-button:active:not(:disabled){transform:scale(.96)}\n.wa-icon-button:disabled{opacity:.4;cursor:default}\n\n/* Select & Popover panels (DESIGN.md \xA75.1, \xA76.3: edgeless thick glass, 16px radius, 6px padding) */\n.wa-select-trigger{\n  display:inline-flex;align-items:center;justify-content:space-between;gap:6px;\n  height:28px;max-width:190px;padding:0 8px 0 10px;\n  border:0;border-radius:var(--wa-radius-button);\n  background:color-mix(in srgb,var(--wa-t1) 5%,transparent);\n  color:var(--wa-t1);font-size:12px;font-weight:500;white-space:nowrap;\n  transition:background-color var(--wa-fast),transform var(--wa-motion-press);\n}\n.wa-select-trigger:hover:not(:disabled),.wa-select-trigger[data-state="open"]{background:var(--wa-hover)}\n.wa-select-trigger:active:not(:disabled){transform:scale(.97)}\n.wa-select-trigger:disabled{opacity:.45;cursor:default}\n.wa-select-value{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.wa-chevron{flex:none;color:var(--wa-t3);transition:transform var(--wa-motion-caret)}\n[data-state="open"]>.wa-chevron{transform:rotate(180deg)}\n\n.wa-menu{\n  z-index:var(--wa-layer-float);\n  min-width:max(128px,var(--radix-select-trigger-width,var(--radix-popover-trigger-width,0px)));\n  max-width:min(360px,calc(100vw - 24px));\n  max-height:var(--radix-select-content-available-height,360px);\n  overflow:auto;padding:6px;border:0;border-radius:var(--wa-radius-card);\n  background:var(--wa-glass-panel);\n  -webkit-backdrop-filter:var(--wa-glass-panel-filter);\n  backdrop-filter:var(--wa-glass-panel-filter);\n  box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);font-size:13px;\n  transform-origin:var(--radix-popover-content-transform-origin,var(--radix-select-content-transform-origin,center top));\n  animation:wa-pop-in var(--wa-pop-in);\n}\n.wa-menu[data-state="closed"]{animation:wa-pop-out var(--wa-pop-out)}\n@keyframes wa-pop-in{from{opacity:0;transform:scale(.94)}}\n@keyframes wa-pop-out{to{opacity:0;transform:scale(.96)}}\n.wa-select-viewport{display:flex;flex-direction:column;gap:2px}\n.wa-menu-item{\n  position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;\n  min-height:34px;padding:0 10px;border-radius:var(--wa-radius-input);\n  outline:none;cursor:pointer;user-select:none;font-size:13px;font-weight:400;\n}\n.wa-menu-item[data-highlighted]{background:var(--wa-hover)}\n.wa-menu-item[data-state="checked"]{background:var(--wa-selected);font-weight:500}\n.wa-menu-item[data-disabled]{opacity:.45;cursor:default}\n.wa-menu-main{display:inline-flex;align-items:baseline;gap:8px;min-width:0}\n.wa-menu-note{color:var(--wa-t3);font-size:11px;font-family:var(--wa-mono);font-variant-numeric:tabular-nums}\n.wa-menu-check{display:inline-flex;flex:none;color:var(--wa-t1)}\n\n/* Switch (DESIGN.md \xA76.5) */\n.wa-switch{\n  position:relative;flex:none;width:36px;height:20px;padding:0;border:0;\n  border-radius:var(--wa-radius-full);background:var(--wa-line2);\n  transition:background-color var(--wa-fast);\n}\n.wa-switch::after{content:"";position:absolute;inset:-4px 0}\n.wa-switch[data-state="checked"]{background:var(--wa-accent)}\n.wa-switch:disabled{opacity:.4;cursor:default}\n.wa-switch-thumb{\n  display:block;width:16px;height:16px;border-radius:50%;\n  background:var(--wa-on-accent);box-shadow:0 1px 2px rgb(0 0 0 / 28%);\n  transform:translateX(2px);transition:transform 180ms var(--wa-ease-enter);\n}\n.wa-switch-thumb[data-state="checked"]{transform:translateX(18px)}\n\n/* Popover sections: Env capsule, More params, Asset picker */\n.wa-popover-panel{padding:14px;display:flex;flex-direction:column;gap:12px}\n.wa-env-popover{width:320px}\n.wa-params-popover{width:356px;max-height:min(460px,calc(100vh - 160px))}\n.wa-picker-popover{width:348px;max-height:360px}\n.wa-pop-head{display:flex;align-items:center;justify-content:space-between;gap:8px}\n.wa-pop-title{margin:0;font-size:13px;font-weight:600;color:var(--wa-t1)}\n.wa-pop-sep{height:1px;background:var(--wa-edge-inner);margin:0}\n.wa-pop-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}\n.wa-pop-label{font-size:12px;font-weight:500;color:var(--wa-t2)}\n.wa-pop-val{font-size:12px;color:var(--wa-t1);font-family:var(--wa-mono);font-variant-numeric:tabular-nums}\n.wa-env-engines{display:flex;flex-direction:column;gap:8px}\n.wa-env-engine{\n  display:flex;align-items:center;justify-content:space-between;gap:8px;\n  padding:8px 10px;border-radius:var(--wa-radius-input);\n  background:color-mix(in srgb,var(--wa-t1) 4%,transparent);\n}\n.wa-env-engine-info{display:flex;flex-direction:column;gap:2px;min-width:0}\n.wa-env-engine-name{font-size:13px;font-weight:500;color:var(--wa-t1)}\n.wa-env-engine-msg{font-size:11px;color:var(--wa-t3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.wa-status-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--wa-t3)}\n.wa-status-dot[data-tone="ok"]{background:var(--wa-ok)}\n.wa-status-dot[data-tone="warn"]{background:var(--wa-warn)}\n.wa-status-dot[data-tone="error"]{background:var(--wa-error)}\n.wa-env-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n\n/* Form inputs inside More params (DESIGN.md \xA76.2) */\n.wa-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}\n.wa-field{display:flex;flex-direction:column;gap:4px;min-width:0}\n.wa-field-label{font-size:12px;font-weight:500;color:var(--wa-t2)}\n.wa-input{\n  width:100%;height:32px;padding:0 10px;min-width:0;\n  border:1px solid var(--wa-line2);border-radius:var(--wa-radius-input);\n  background:transparent;color:var(--wa-t1);font:inherit;font-size:13px;\n  transition:border-color var(--wa-fast);\n}\n.wa-input:focus{border-color:var(--wa-t2)}\n.wa-input[aria-invalid="true"]{border-color:var(--wa-error)}\n.wa-input::placeholder{color:var(--wa-t3)}\n.wa-input::-webkit-outer-spin-button,.wa-input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}\n.wa-lora-list{display:flex;flex-direction:column;gap:8px}\n.wa-lora-row{display:flex;align-items:center;gap:6px;min-width:0}\n.wa-lora-select{flex:1 1 0;min-width:0;max-width:none;height:32px}\n.wa-lora-weight{width:68px;flex:none;text-align:right;font-family:var(--wa-mono);font-variant-numeric:tabular-nums}\n.wa-empty-note{margin:0;color:var(--wa-t3);font-size:12px}\n\n.wa-picker-grid{\n  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;\n  max-height:260px;overflow:auto;\n}\n.wa-picker-item{\n  position:relative;aspect-ratio:1/1;padding:0;border:1px solid var(--wa-edge-inner);\n  border-radius:var(--wa-radius-sm);overflow:hidden;background:var(--wa-control);\n}\n.wa-picker-item:hover{border-color:var(--wa-line2)}\n.wa-picker-item[aria-pressed="true"]{border-color:var(--wa-t1);box-shadow:inset 0 0 0 1px var(--wa-t1)}\n\n.wa-params-dot{\n  width:6px;height:6px;border-radius:50%;background:var(--wa-accent);flex:none;\n}\n\n/* Field error bubble & Panel alert (U-108) */\n.wa-field-bubble{\n  position:absolute;right:0;bottom:calc(100% + 8px);z-index:var(--wa-layer-float);\n  max-width:min(320px,100%);padding:6px 10px;border-radius:var(--wa-radius-sm);\n  background:var(--wa-error-soft);border:1px solid color-mix(in srgb,var(--wa-error) 35%,transparent);\n  color:var(--wa-error);font-size:12px;font-weight:500;line-height:1.4;\n  box-shadow:var(--wa-glass-shadow);animation:wa-pop-in var(--wa-pop-in);\n}\n.wa-panel-alert{\n  display:flex;align-items:center;gap:10px;padding:10px 12px;\n  border-radius:var(--wa-radius-card);background:var(--wa-error-soft);\n  border:1px solid color-mix(in srgb,var(--wa-error) 30%,transparent);\n  color:var(--wa-t1);\n}\n.wa-panel-alert-icon{flex:none;color:var(--wa-error);display:inline-flex}\n.wa-panel-alert-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}\n.wa-panel-alert-title{font-size:13px;font-weight:500;color:var(--wa-error)}\n.wa-panel-alert-detail{font-size:12px;color:var(--wa-t2);overflow-wrap:anywhere}\n\n/* Tooltip (DESIGN.md \xA76.6) */\n.wa-tooltip{\n  z-index:var(--wa-layer-float);display:inline-flex;align-items:center;gap:6px;\n  max-width:300px;padding:5px 9px;border-radius:var(--wa-radius-sm);\n  background:var(--wa-t1);color:var(--wa-canvas);\n  font-size:12px;font-weight:500;line-height:1.4;\n  animation:wa-pop-in var(--wa-pop-in);\n}\n.wa-kbd{\n  display:inline-flex;align-items:center;justify-content:center;\n  min-width:18px;height:18px;padding:0 4px;border-radius:var(--wa-radius-xs);\n  background:color-mix(in srgb,var(--wa-canvas) 16%,transparent);\n  font-family:var(--wa-mono);font-size:11px;font-weight:500;\n}\n\n/* Toast (DESIGN.md \xA78.1): top-center of stage so it never overlaps the bottom floating composer */\n.wa-toast{\n  position:absolute;left:50%;top:14px;z-index:var(--wa-layer-float);\n  transform:translateX(-50%);\n  display:inline-flex;align-items:center;gap:10px;\n  max-width:min(460px,calc(100% - 32px));min-height:40px;padding:8px 14px;\n  overflow:hidden;border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-card);\n  background:var(--wa-glass-panel);\n  -webkit-backdrop-filter:var(--wa-glass-panel-filter);\n  backdrop-filter:var(--wa-glass-panel-filter);\n  box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);font-size:13px;\n  animation:wa-toast-in 200ms var(--wa-ease-enter);\n}\n.wa-toast[data-tone="error"] .wa-toast-text{color:var(--wa-error)}\n@keyframes wa-toast-in{from{opacity:0;transform:translate(-50%,-8px)}}\n.wa-toast-text{min-width:0;overflow-wrap:anywhere}\n.wa-toast-action{\n  flex:none;height:26px;padding:0 10px;border:0;border-radius:var(--wa-radius-sm);\n  background:color-mix(in srgb,var(--wa-t1) 10%,transparent);\n  color:var(--wa-t1);font-size:12px;font-weight:500;\n}\n.wa-toast-action:hover{background:color-mix(in srgb,var(--wa-t1) 16%,transparent)}\n.wa-toast-timer{\n  position:absolute;left:0;right:0;bottom:0;height:2px;\n  background:var(--wa-accent);transform-origin:left;\n  animation:wa-toast-bar linear forwards;\n}\n.wa-toast[data-paused="true"] .wa-toast-timer{animation-play-state:paused}\n@keyframes wa-toast-bar{from{transform:scaleX(1)}to{transform:scaleX(0)}}\n\n/* First-run checklist & Unsupported platform views */\n.wa-center-view{\n  flex:1;min-height:0;overflow:auto;\n  display:flex;flex-direction:column;align-items:center;\n  padding:40px 24px 56px;\n}\n.wa-checklist{\n  width:min(720px,100%);display:flex;flex-direction:column;gap:20px;\n}\n.wa-checklist-head{\n  display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap;\n}\n.wa-checklist-title{margin:0;font-size:20px;font-weight:600;line-height:1.35;color:var(--wa-t1)}\n.wa-checklist-sub{margin:6px 0 0;font-size:13px;color:var(--wa-t2)}\n.wa-check-list{\n  margin:0;padding:0;list-style:none;\n  border:1px solid var(--wa-line);border-radius:var(--wa-radius-card);\n  background:var(--wa-surface);overflow:hidden;\n}\n.wa-check-row{\n  display:flex;align-items:flex-start;gap:12px;padding:14px 16px;\n}\n.wa-check-row+.wa-check-row{border-top:1px solid var(--wa-line)}\n.wa-check-icon{flex:none;margin-top:2px;display:inline-flex}\n.wa-check-icon[data-status="ok"]{color:var(--wa-ok)}\n.wa-check-icon[data-status="warning"]{color:var(--wa-warn)}\n.wa-check-icon[data-status="blocked"]{color:var(--wa-error)}\n.wa-check-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}\n.wa-check-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.wa-check-name{font-size:14px;font-weight:500;color:var(--wa-t1)}\n.wa-check-tag{\n  display:inline-flex;align-items:center;height:20px;padding:0 8px;\n  border-radius:var(--wa-radius-full);font-size:11px;font-weight:500;\n}\n.wa-check-tag[data-status="ok"]{background:var(--wa-ok-soft);color:var(--wa-ok)}\n.wa-check-tag[data-status="warning"]{background:var(--wa-warn-soft);color:var(--wa-warn)}\n.wa-check-tag[data-status="blocked"]{background:var(--wa-error-soft);color:var(--wa-error)}\n.wa-check-msg{margin:0;font-size:13px;color:var(--wa-t2);overflow-wrap:anywhere}\n.wa-check-hint{margin:0;font-size:12px;color:var(--wa-t3);overflow-wrap:anywhere}\n.wa-missing-list{\n  margin:6px 0 0;padding:8px 10px;list-style:none;\n  border-radius:var(--wa-radius-input);background:var(--wa-control);\n  display:flex;flex-direction:column;gap:4px;font-size:12px;\n}\n.wa-missing-item{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;color:var(--wa-t2)}\n.wa-missing-file{font-family:var(--wa-mono);color:var(--wa-t1);overflow-wrap:anywhere}\n.wa-missing-dir{font-family:var(--wa-mono);font-size:11px;color:var(--wa-t3)}\n\n/* Empty states (DESIGN.md \xA76.9: centered concise text, max 480px, no illustration) */\n.wa-empty{\n  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;\n  max-width:480px;margin:auto;padding:72px 24px;text-align:center;\n}\n.wa-empty-title{margin:0;font-size:16px;font-weight:600;color:var(--wa-t1)}\n.wa-empty-text{margin:0;font-size:13px;color:var(--wa-t2);line-height:1.6}\n\n/* Asset Viewer overlay (in-stage so companion chat stays usable; click scrim closes per DESIGN.md \xA76.8) */\n.wa-viewer-scrim{\n  position:absolute;inset:0;z-index:var(--wa-layer-scrim);\n  display:flex;align-items:center;justify-content:center;padding:16px;\n  background:var(--wa-scrim);\n  -webkit-backdrop-filter:var(--wa-scrim-filter);\n  backdrop-filter:var(--wa-scrim-filter);\n  animation:wa-fade-in 160ms var(--wa-ease-enter);\n}\n@keyframes wa-fade-in{from{opacity:0}}\n.wa-viewer{\n  position:relative;display:flex;width:min(1120px,100%);height:min(760px,100%);\n  overflow:hidden;border:1px solid var(--wa-edge-float);border-radius:var(--wa-radius-card);\n  background:var(--wa-elevate);box-shadow:var(--wa-glass-shadow);color:var(--wa-t1);\n}\n/* Showcase pane (U-155: full height flush edge, fixed size across navigation per U-033) */\n.wa-viewer-media{\n  position:relative;flex:1 1 0;min-width:0;min-height:0;\n  display:flex;align-items:center;justify-content:center;\n  background:var(--wa-frame);overflow:hidden;\n}\n.wa-viewer-media .wa-img-wrap{background:var(--wa-frame)}\n.wa-viewer-media .wa-img{object-fit:contain}\n.wa-viewer-nav{\n  position:absolute;top:50%;transform:translateY(-50%);z-index:4;\n  width:36px;height:36px;border:0;border-radius:50%;\n  display:inline-flex;align-items:center;justify-content:center;\n  background:rgb(17 17 17 / 62%);color:var(--wa-on-media);\n  transition:background-color var(--wa-fast);\n}\n.wa-viewer-nav:hover{background:rgb(17 17 17 / 86%)}\n.wa-viewer-prev{left:12px}\n.wa-viewer-next{right:12px}\n\n/* Custom VideoPlayer inside viewer */\n.wa-video-player{\n  position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;\n  background:var(--wa-frame);color:var(--wa-on-media);\n}\n.wa-video-player video{display:block;width:100%;height:100%;object-fit:contain;cursor:pointer}\n.wa-video-big-play{\n  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);\n  width:56px;height:56px;border:0;border-radius:50%;\n  display:inline-flex;align-items:center;justify-content:center;\n  background:rgb(17 17 17 / 65%);color:var(--wa-on-media);\n}\n.wa-video-big-play:hover{background:rgb(17 17 17 / 85%)}\n.wa-video-bar{\n  position:absolute;left:14px;right:14px;bottom:14px;\n  display:flex;align-items:center;gap:8px;height:36px;padding:0 8px;\n  border-radius:var(--wa-radius-full);background:rgb(17 17 17 / 72%);\n  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);\n  transition:opacity var(--wa-fast);\n}\n.wa-video-player[data-still="true"] .wa-video-bar{opacity:0}\n.wa-video-btn{\n  flex:none;width:28px;height:28px;border:0;border-radius:50%;\n  display:inline-flex;align-items:center;justify-content:center;\n  background:transparent;color:var(--wa-on-media);\n}\n.wa-video-btn:hover{background:rgb(255 255 255 / 16%)}\n.wa-video-time{\n  flex:none;font-size:12px;font-family:var(--wa-mono);font-variant-numeric:tabular-nums;\n  color:var(--wa-on-media);opacity:.9;\n}\n.wa-video-track{position:relative;flex:1;height:20px;cursor:pointer;touch-action:none}\n.wa-video-track::before,.wa-video-track i{\n  content:"";position:absolute;left:0;right:0;top:50%;height:3px;margin-top:-1.5px;border-radius:2px;\n}\n.wa-video-track::before{background:rgb(255 255 255 / 26%)}\n.wa-video-track i{display:block;background:var(--wa-on-media);transform-origin:left}\n\n/* Viewer right parameter sidebar */\n.wa-viewer-side{\n  flex:0 0 356px;min-width:0;min-height:0;display:flex;flex-direction:column;\n  border-left:1px solid var(--wa-edge-inner);background:var(--wa-elevate);\n}\n.wa-viewer-head{\n  flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;\n  height:52px;padding:0 12px 0 18px;border-bottom:1px solid var(--wa-edge-inner);\n}\n.wa-viewer-head-meta{display:flex;align-items:center;gap:8px;min-width:0}\n.wa-viewer-kind{font-size:14px;font-weight:600;color:var(--wa-t1)}\n.wa-viewer-time{font-size:12px;color:var(--wa-t3);font-family:var(--wa-mono);font-variant-numeric:tabular-nums}\n.wa-viewer-scroll{\n  flex:1;min-height:0;overflow:auto;padding:16px 18px;\n  display:flex;flex-direction:column;gap:16px;\n}\n\n/* Compact multi-column spec grid (U-030) */\n.wa-spec-grid{\n  display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0;\n  border:1px solid var(--wa-edge-inner);border-radius:var(--wa-radius-button);\n  background:var(--wa-elevate);overflow:hidden;\n}\n.wa-spec-cell{\n  padding:8px 10px;background:var(--wa-elevate);\n  box-shadow:inset -1px -1px 0 0 var(--wa-edge-inner);\n  display:flex;flex-direction:column;gap:2px;min-width:0;\n}\n.wa-spec-cell[data-span="full"]{grid-column:1/-1}\n.wa-spec-label{font-size:11px;color:var(--wa-t3)}\n.wa-spec-value{\n  font-size:12px;font-weight:500;color:var(--wa-t1);\n  font-family:var(--wa-mono);font-variant-numeric:tabular-nums;\n  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\n}\n\n/* Collapsible prompt block (U-031) */\n.wa-prompt-section{display:flex;flex-direction:column;gap:8px}\n.wa-prompt-toggle{\n  display:flex;align-items:center;justify-content:space-between;gap:8px;\n  width:100%;padding:0 0 8px;border:0;border-bottom:1px solid var(--wa-edge-inner);\n  background:transparent;color:var(--wa-t2);font-size:12px;font-weight:500;\n}\n.wa-prompt-toggle:hover{color:var(--wa-t1)}\n.wa-prompt-text{\n  margin:0;font-size:13px;line-height:1.6;color:var(--wa-t1);\n  white-space:pre-wrap;overflow-wrap:anywhere;\n}\n.wa-tags{display:flex;flex-wrap:wrap;gap:6px}\n.wa-tag{\n  display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 8px;\n  border:1px solid var(--wa-line);border-radius:var(--wa-radius-full);\n  color:var(--wa-t2);font-size:11px;font-family:var(--wa-mono);\n}\n.wa-source-frame{\n  display:flex;align-items:center;gap:10px;padding:8px;\n  border:1px solid var(--wa-edge-inner);border-radius:var(--wa-radius-button);\n  background:transparent;text-align:left;width:100%;\n}\n.wa-source-frame:hover{background:var(--wa-hover)}\n\n.wa-viewer-foot{\n  flex:none;display:flex;flex-direction:column;gap:8px;\n  padding:12px 18px 16px;border-top:1px solid var(--wa-edge-inner);\n}\n.wa-viewer-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}\n.wa-viewer-actions .wa-button{flex:1 1 auto}\n\n/* Responsive container queries (DESIGN.md \xA77.2\u2013\xA77.3, U-025) */\n@container winaigc (max-width:820px){\n  .wa-viewer{flex-direction:column;height:100%}\n  .wa-viewer-media{flex:1 1 52%;min-height:220px}\n  .wa-viewer-side{flex:0 0 auto;max-height:48%;border-left:0;border-top:1px solid var(--wa-edge-inner)}\n}\n@container winaigc (max-width:720px){\n  .wa-composer-wrap{padding:10px 16px 56px}\n}\n@container winaigc (max-width:640px){\n  .wa-bar{--wa-bar-gutter:14px;gap:6px}\n  .wa-gallery-scroll{padding:14px 14px 196px}\n  .wa-composer-wrap{padding:8px 12px 12px}\n  .wa-search{width:130px}\n  .wa-env-vram{display:none}\n}\n@container wabar (max-width:440px){\n  .wa-bar>[data-vora-band-title]{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}\n  .wa-search{width:96px;min-width:72px}\n}\n@media (pointer:coarse){\n  .wa-icon-button[data-size="xs"],.wa-search-clear{position:relative}\n  .wa-icon-button[data-size="xs"]::after,.wa-search-clear::after{content:"";position:absolute;inset:-10px}\n}\n@media (forced-colors:active){\n  .wa-meter{forced-color-adjust:none;background:Canvas;outline:1px solid CanvasText}\n  .wa-meter>i{background:Highlight}\n}\n@media (prefers-reduced-motion:reduce){\n  .dshp-win-aigc .wa-spin,.dshp-win-aigc .wa-img-skeleton{animation:none!important}\n  .dshp-win-aigc *{scroll-behavior:auto!important}\n  .wa-menu,.wa-toast,.wa-viewer-scrim,.wa-field-bubble{animation-duration:1ms!important}\n}\n';

// packages/dsh-win-aigc/dsh/client.source.js
var CSS_ID = "@dsh-plugins/dsh-win-aigc/client.css";
function ensureCss() {
  if (document.querySelector('style[data-plugin-css="'.concat(CSS_ID, '"]'))) return;
  let tag = document.createElement("style");
  tag.dataset.plugin = "@dsh-plugins/dsh-win-aigc", tag.dataset.pluginCss = CSS_ID, tag.textContent = WIN_AIGC_CSS, document.head.appendChild(tag);
}
function removeCss() {
  document.querySelector('style[data-plugin-css="'.concat(CSS_ID, '"]'))?.remove();
}
var inject = [];
function apply(ctx) {
  ctx.inject(["assistantApps", "connection"], (scope) => {
    ensureCss();
    let component = createWinAigcApp({ call: createCall(scope.connection.rpc) }), unregister = scope.assistantApps.register({
      id: "dsh-win-aigc",
      label: "\u672C\u5730\u751F\u6210",
      order: 35,
      icon: (h9) => h9(AppIcon),
      component,
      companionConversation: !0
    });
    scope.effect(() => () => {
      unregister(), removeCss();
    }, "dsh-win-aigc: browser lifecycle");
  });
}

    })(module, exports, require)
    return module.exports
  },
})
