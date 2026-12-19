// Generated from packages/dsh-vora/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-vora",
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

// packages/dsh-vora/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);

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

// node_modules/@radix-ui/react-context/dist/index.mjs
var React4 = __toESM(require("react"), 1), import_jsx_runtime2 = require("react/jsx-runtime"), __defProp5 = Object.defineProperty, __name4 = (target, value) => __defProp5(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createContext2(rootComponentName, defaultContext) {
  let Context = React4.createContext(defaultContext);
  Context.displayName = rootComponentName + "Context";
  let Provider = /* @__PURE__ */ __name4((props) => {
    let { children, ...context } = props, value = React4.useMemo(() => context, Object.values(context));
    return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Context.Provider, { value, children });
  }, "Provider");
  Provider.displayName = rootComponentName + "Provider";
  function useContext22(consumerName, options2 = {}) {
    let { optional = !1 } = options2, context = React4.useContext(Context);
    if (context) return context;
    if (defaultContext !== void 0) return defaultContext;
    if (!optional)
      throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
  }
  return __name4(useContext22, "useContext"), [Provider, useContext22];
}
__name4(createContext2, "createContext");
// @__NO_SIDE_EFFECTS__
function createContextScope(scopeName, createContextScopeDeps = []) {
  let defaultContexts = [];
  function createContext32(rootComponentName, defaultContext) {
    let BaseContext = React4.createContext(defaultContext);
    BaseContext.displayName = rootComponentName + "Context";
    let index2 = defaultContexts.length;
    defaultContexts = [...defaultContexts, defaultContext];
    let Provider = /* @__PURE__ */ __name4((props) => {
      let { scope, children, ...context } = props, Context = scope?.[scopeName]?.[index2] || BaseContext, value = React4.useMemo(() => context, Object.values(context));
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Context.Provider, { value, children });
    }, "Provider");
    Provider.displayName = rootComponentName + "Provider";
    function useContext22(consumerName, scope, options2 = {}) {
      let { optional = !1 } = options2, Context = scope?.[scopeName]?.[index2] || BaseContext, context = React4.useContext(Context);
      if (context) return context;
      if (defaultContext !== void 0) return defaultContext;
      if (!optional)
        throw new Error("`".concat(consumerName, "` must be used within `").concat(rootComponentName, "`"));
    }
    return __name4(useContext22, "useContext"), [Provider, useContext22];
  }
  __name4(createContext32, "createContext");
  let createScope = /* @__PURE__ */ __name4(() => {
    let scopeContexts = defaultContexts.map((defaultContext) => React4.createContext(defaultContext));
    return /* @__PURE__ */ __name4(function(scope) {
      let contexts = scope?.[scopeName] || scopeContexts;
      return React4.useMemo(
        () => ({ ["__scope".concat(scopeName)]: { ...scope, [scopeName]: contexts } }),
        [scope, contexts]
      );
    }, "useScope");
  }, "createScope");
  return createScope.scopeName = scopeName, [createContext32, composeContextScopes(createScope, ...createContextScopeDeps)];
}
__name4(createContextScope, "createContextScope");
function composeContextScopes(...scopes) {
  let baseScope = scopes[0];
  if (scopes.length === 1) return baseScope;
  let createScope = /* @__PURE__ */ __name4(() => {
    let scopeHooks = scopes.map((createScope2) => ({
      useScope: createScope2(),
      scopeName: createScope2.scopeName
    }));
    return /* @__PURE__ */ __name4(function(overrideScopes) {
      let nextScopes = scopeHooks.reduce((nextScopes2, { useScope, scopeName }) => {
        let currentScope = useScope(overrideScopes)["__scope".concat(scopeName)];
        return { ...nextScopes2, ...currentScope };
      }, {});
      return React4.useMemo(() => ({ ["__scope".concat(baseScope.scopeName)]: nextScopes }), [nextScopes]);
    }, "useComposedScopes");
  }, "createScope");
  return createScope.scopeName = baseScope.scopeName, createScope;
}
__name4(composeContextScopes, "composeContextScopes");

// node_modules/@radix-ui/react-collection/dist/index.mjs
var React5 = __toESM(require("react"), 1);
var import_jsx_runtime3 = require("react/jsx-runtime"), React22 = __toESM(require("react"), 1);
var import_jsx_runtime4 = require("react/jsx-runtime"), __defProp6 = Object.defineProperty, __name5 = (target, value) => __defProp6(target, "name", { value, configurable: !0 });
// @__NO_SIDE_EFFECTS__
function createCollection(name) {
  let PROVIDER_NAME = name + "CollectionProvider", [createCollectionContext, createCollectionScope3] = createContextScope(PROVIDER_NAME), [CollectionProviderImpl, useCollectionContext] = createCollectionContext(
    PROVIDER_NAME,
    { collectionRef: { current: null }, itemMap: /* @__PURE__ */ new Map() }
  ), CollectionProvider = /* @__PURE__ */ __name5((props) => {
    let { scope, children } = props, ref = React5.useRef(null), itemMap = React5.useRef(/* @__PURE__ */ new Map()).current;
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CollectionProviderImpl, { scope, itemMap, collectionRef: ref, children });
  }, "CollectionProvider");
  CollectionProvider.displayName = PROVIDER_NAME;
  let COLLECTION_SLOT_NAME = name + "CollectionSlot", CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME), CollectionSlot = React5.forwardRef(
    (props, forwardedRef) => {
      let { scope, children } = props, context = useCollectionContext(COLLECTION_SLOT_NAME, scope), composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
      return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CollectionSlotImpl, { ref: composedRefs, children });
    }
  );
  CollectionSlot.displayName = COLLECTION_SLOT_NAME;
  let ITEM_SLOT_NAME = name + "CollectionItemSlot", ITEM_DATA_ATTR = "data-radix-collection-item", CollectionItemSlotImpl = createSlot(ITEM_SLOT_NAME), CollectionItemSlot = React5.forwardRef(
    (props, forwardedRef) => {
      let { scope, children, ...itemData } = props, ref = React5.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), context = useCollectionContext(ITEM_SLOT_NAME, scope);
      return React5.useEffect(() => (context.itemMap.set(ref, { ref, ...itemData }), () => {
        context.itemMap.delete(ref);
      })), /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: "", ref: composedRefs, children });
    }
  );
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;
  function useCollection3(scope) {
    let context = useCollectionContext(name + "CollectionConsumer", scope);
    return React5.useCallback(() => {
      let collectionNode = context.collectionRef.current;
      if (!collectionNode) return [];
      let orderedNodes = Array.from(collectionNode.querySelectorAll("[".concat(ITEM_DATA_ATTR, "]")));
      return Array.from(context.itemMap.values()).sort(
        (a, b) => orderedNodes.indexOf(a.ref.current) - orderedNodes.indexOf(b.ref.current)
      );
    }, [context.collectionRef, context.itemMap]);
  }
  return __name5(useCollection3, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    useCollection3,
    createCollectionScope3
  ];
}
__name5(createCollection, "createCollection");
var __instanciated = /* @__PURE__ */ new WeakMap(), OrderedDict = class _OrderedDict extends Map {
  static {
    __name5(this, "OrderedDict");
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
__name5(at, "at");
function toSafeIndex(array, index2) {
  let length = array.length, relativeIndex = toSafeInteger(index2), actualIndex = relativeIndex >= 0 ? relativeIndex : length + relativeIndex;
  return actualIndex < 0 || actualIndex >= length ? -1 : actualIndex;
}
__name5(toSafeIndex, "toSafeIndex");
function toSafeInteger(number) {
  return number !== number || number === 0 ? 0 : Math.trunc(number);
}
__name5(toSafeInteger, "toSafeInteger");
// @__NO_SIDE_EFFECTS__
function createCollection2(name) {
  let PROVIDER_NAME = name + "CollectionProvider", [createCollectionContext, createCollectionScope3] = createContextScope(PROVIDER_NAME), [CollectionContextProvider, useCollectionContext] = createCollectionContext(
    PROVIDER_NAME,
    {
      collectionElement: null,
      collectionRef: { current: null },
      collectionRefObject: { current: null },
      itemMap: new OrderedDict(),
      setItemMap: /* @__PURE__ */ __name5(() => {
      }, "setItemMap")
    }
  ), CollectionProvider = /* @__PURE__ */ __name5(({ state, ...props }) => state ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionProviderImpl, { ...props, state }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionInit, { ...props }), "CollectionProvider");
  CollectionProvider.displayName = PROVIDER_NAME;
  let CollectionInit = /* @__PURE__ */ __name5((props) => {
    let state = useInitCollection();
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionProviderImpl, { ...props, state });
  }, "CollectionInit");
  CollectionInit.displayName = PROVIDER_NAME + "Init";
  let CollectionProviderImpl = /* @__PURE__ */ __name5((props) => {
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
    }, [collectionElement]), /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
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
  CollectionProviderImpl.displayName = PROVIDER_NAME + "Impl";
  let COLLECTION_SLOT_NAME = name + "CollectionSlot", CollectionSlotImpl = createSlot(COLLECTION_SLOT_NAME), CollectionSlot = React22.forwardRef(
    (props, forwardedRef) => {
      let { scope, children } = props, context = useCollectionContext(COLLECTION_SLOT_NAME, scope), composedRefs = useComposedRefs(forwardedRef, context.collectionRef);
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionSlotImpl, { ref: composedRefs, children });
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
      }, [element, memoizedItemData, setItemMap]), /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CollectionItemSlotImpl, { [ITEM_DATA_ATTR]: "", ref: composedRefs, children });
    }
  );
  CollectionItemSlot.displayName = ITEM_SLOT_NAME;
  function useInitCollection() {
    return React22.useState(new OrderedDict());
  }
  __name5(useInitCollection, "useInitCollection");
  function useCollection3(scope) {
    let { itemMap } = useCollectionContext(name + "CollectionConsumer", scope);
    return itemMap;
  }
  return __name5(useCollection3, "useCollection"), [
    { Provider: CollectionProvider, Slot: CollectionSlot, ItemSlot: CollectionItemSlot },
    {
      createCollectionScope: createCollectionScope3,
      useCollection: useCollection3,
      useInitCollection
    }
  ];
}
__name5(createCollection2, "createCollection");
function shallowEqual(a, b) {
  if (a === b) return !0;
  if (typeof a != "object" || typeof b != "object" || a == null || b == null) return !1;
  let keysA = Object.keys(a), keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return !1;
  for (let key of keysA)
    if (!Object.prototype.hasOwnProperty.call(b, key) || a[key] !== b[key]) return !1;
  return !0;
}
__name5(shallowEqual, "shallowEqual");
function isElementPreceding(a, b) {
  return !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING);
}
__name5(isElementPreceding, "isElementPreceding");
function sortByDocumentPosition(a, b) {
  return !a[1].element || !b[1].element ? 0 : isElementPreceding(a[1].element, b[1].element) ? -1 : 1;
}
__name5(sortByDocumentPosition, "sortByDocumentPosition");
function getChildListObserver(callback) {
  return new MutationObserver((mutationsList) => {
    for (let mutation of mutationsList)
      if (mutation.type === "childList") {
        callback();
        return;
      }
  });
}
__name5(getChildListObserver, "getChildListObserver");

// node_modules/@radix-ui/primitive/dist/index.mjs
var __defProp7 = Object.defineProperty, __name6 = (target, value) => __defProp7(target, "name", { value, configurable: !0 }), canUseDOM = !!(typeof window < "u" && window.document && window.document.createElement);
function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = !0 } = {}) {
  return /* @__PURE__ */ __name6(function(event) {
    if (originalEventHandler?.(event), checkForDefaultPrevented === !1 || !event || !event.defaultPrevented)
      return ourEventHandler?.(event);
  }, "handleEvent");
}
__name6(composeEventHandlers, "composeEventHandlers");
function getOwnerWindow(element) {
  if (!canUseDOM)
    throw new Error("Cannot access window outside of the DOM");
  return element?.ownerDocument?.defaultView ?? window;
}
__name6(getOwnerWindow, "getOwnerWindow");
function getOwnerDocument(element) {
  if (!canUseDOM)
    throw new Error("Cannot access document outside of the DOM");
  return element?.ownerDocument ?? document;
}
__name6(getOwnerDocument, "getOwnerDocument");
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
__name6(getActiveElement, "getActiveElement");
function isFrame(element) {
  return element.tagName === "IFRAME";
}
__name6(isFrame, "isFrame");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React8 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React6 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React6.useLayoutEffect : () => {
};

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React23 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var React7 = __toESM(require("react"), 1), __defProp8 = Object.defineProperty, __name7 = (target, value) => __defProp8(target, "name", { value, configurable: !0 }), useReactEffectEvent = React7[" useEffectEvent ".trim().toString()], useReactInsertionEffect = React7[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
  if (typeof useReactEffectEvent == "function")
    return useReactEffectEvent(callback);
  let ref = React7.useRef(() => {
    throw new Error("Cannot call an event handler while rendering.");
  });
  return typeof useReactInsertionEffect == "function" ? useReactInsertionEffect(() => {
    ref.current = callback;
  }) : useLayoutEffect2(() => {
    ref.current = callback;
  }), React7.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name7(useEffectEvent, "useEffectEvent");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp9 = Object.defineProperty, __name8 = (target, value) => __defProp9(target, "name", { value, configurable: !0 }), useInsertionEffect = React8[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({
  prop,
  defaultProp,
  onChange = /* @__PURE__ */ __name8(() => {
  }, "onChange"),
  caller
}) {
  let [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
    defaultProp,
    onChange
  }), isControlled = prop !== void 0, value = isControlled ? prop : uncontrolledProp;
  if (IS_DEVELOPMENT) {
    let isControlledRef = React8.useRef(prop !== void 0);
    React8.useEffect(() => {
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
  let setValue = React8.useCallback(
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
__name8(useControllableState, "useControllableState");
function useUncontrolledState({
  defaultProp,
  onChange
}) {
  let [value, setValue] = React8.useState(defaultProp), prevValueRef = React8.useRef(value), onChangeRef = React8.useRef(onChange);
  return useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]), React8.useEffect(() => {
    prevValueRef.current !== value && (onChangeRef.current?.(value), prevValueRef.current = value);
  }, [value, prevValueRef]), [value, setValue, onChangeRef];
}
__name8(useUncontrolledState, "useUncontrolledState");
function isFunction(value) {
  return typeof value == "function";
}
__name8(isFunction, "isFunction");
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
__name8(useControllableStateReducer, "useControllableStateReducer");

// node_modules/@radix-ui/react-presence/dist/index.mjs
var React24 = __toESM(require("react"), 1);
var React9 = __toESM(require("react"), 1), __defProp10 = Object.defineProperty, __name9 = (target, value) => __defProp10(target, "name", { value, configurable: !0 });
function useStateMachine(initialState, machine) {
  return React9.useReducer((state, event) => machine[state][event] ?? state, initialState);
}
__name9(useStateMachine, "useStateMachine");
var Presence = /* @__PURE__ */ __name9((props) => {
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
      let timeoutId, ownerWindow = node.ownerDocument.defaultView ?? window, handleAnimationEnd = /* @__PURE__ */ __name9((event) => {
        let isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
        if (event.target === node && isCurrentAnimation && (send("ANIMATION_END"), !prevPresentRef.current)) {
          let currentFillMode = node.style.animationFillMode;
          node.style.animationFillMode = "forwards", timeoutId = ownerWindow.setTimeout(() => {
            node.style.animationFillMode === "forwards" && (node.style.animationFillMode = currentFillMode);
          });
        }
      }, "handleAnimationEnd"), handleAnimationStart = /* @__PURE__ */ __name9((event) => {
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
__name9(usePresence, "usePresence");
function setRef2(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name9(setRef2, "setRef");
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
__name9(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
  return styles?.animationName || "none";
}
__name9(getAnimationName, "getAnimationName");
function getElementRef2(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name9(getElementRef2, "getElementRef");

// node_modules/@radix-ui/react-id/dist/index.mjs
var React10 = __toESM(require("react"), 1);
var __defProp11 = Object.defineProperty, __name10 = (target, value) => __defProp11(target, "name", { value, configurable: !0 }), useReactId = React10[" useId ".trim().toString()] || (() => {
}), count = 0;
function useId(deterministicId) {
  let [id, setId] = React10.useState(useReactId());
  return useLayoutEffect2(() => {
    deterministicId || setId((reactId) => reactId ?? String(count++));
  }, [deterministicId]), deterministicId || (id ? "radix-".concat(id) : "");
}
__name10(useId, "useId");

// node_modules/@radix-ui/react-direction/dist/index.mjs
var React11 = __toESM(require("react"), 1), import_jsx_runtime5 = require("react/jsx-runtime"), __defProp12 = Object.defineProperty, __name11 = (target, value) => __defProp12(target, "name", { value, configurable: !0 }), DirectionContext = React11.createContext(void 0);
function useDirection(localDir) {
  let globalDir = React11.useContext(DirectionContext);
  return localDir || globalDir || "ltr";
}
__name11(useDirection, "useDirection");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React13 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React12 = __toESM(require("react"), 1), __defProp13 = Object.defineProperty, __name12 = (target, value) => __defProp13(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React12.useRef(callback);
  return React12.useEffect(() => {
    callbackRef.current = callback;
  }), React12.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name12(useCallbackRef, "useCallbackRef");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var import_jsx_runtime6 = require("react/jsx-runtime"), __defProp14 = Object.defineProperty, __name13 = (target, value) => __defProp14(target, "name", { value, configurable: !0 }), CONTEXT_UPDATE = "dismissableLayer.update", POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside", FOCUS_OUTSIDE = "dismissableLayer.focusOutside", originalBodyPointerEvents, DismissableLayerContext = React13.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set(),
  // Outside elements that belong to a layer's own dismiss affordance (eg, a
  // dialog overlay). Pressing them should dismiss the layer regardless of
  // whether or not they stop propagation.
  //
  // See https://github.com/radix-ui/primitives/issues/3346
  dismissableSurfaces: /* @__PURE__ */ new Set()
}), DismissableLayer = /* @__PURE__ */ React13.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name13(function(props, forwardedRef) {
    let {
      disableOutsidePointerEvents = !1,
      deferPointerDownOutside = !1,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      ...layerProps
    } = props, context = React13.useContext(DismissableLayerContext), [node, setNode] = React13.useState(null), ownerDocument = node?.ownerDocument ?? globalThis?.document, [, force] = React13.useState({}), composedRefs = useComposedRefs(forwardedRef, setNode), layers = Array.from(context.layers), [highestLayerWithOutsidePointerEventsDisabled] = [
      ...context.layersWithOutsidePointerEventsDisabled
    ].slice(-1), highestLayerWithOutsidePointerEventsDisabledIndex = highestLayerWithOutsidePointerEventsDisabled ? layers.indexOf(highestLayerWithOutsidePointerEventsDisabled) : -1, index2 = node ? layers.indexOf(node) : -1, isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0, isPointerEventsEnabled = index2 >= highestLayerWithOutsidePointerEventsDisabledIndex, isDeferredPointerDownOutsideRef = React13.useRef(!1), pointerDownOutside = usePointerDownOutside(
      (event) => {
        onPointerDownOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.();
      },
      {
        ownerDocument,
        deferPointerDownOutside,
        isDeferredPointerDownOutsideRef,
        dismissableSurfaces: context.dismissableSurfaces,
        shouldHandlePointerDownOutside: React13.useCallback(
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
    return React13.useEffect(() => {
      if (isHighestLayer)
        return ownerDocument.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: !0 });
    }, [ownerDocument, isHighestLayer, handleKeyDown]), React13.useEffect(() => {
      if (node)
        return disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.size === 0 && (originalBodyPointerEvents = ownerDocument.body.style.pointerEvents, ownerDocument.body.style.pointerEvents = "none"), context.layersWithOutsidePointerEventsDisabled.add(node)), context.layers.add(node), dispatchUpdate(), () => {
          disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.delete(node), context.layersWithOutsidePointerEventsDisabled.size === 0 && (ownerDocument.body.style.pointerEvents = originalBodyPointerEvents));
        };
    }, [node, ownerDocument, disableOutsidePointerEvents, context]), React13.useEffect(() => () => {
      node && (context.layers.delete(node), context.layersWithOutsidePointerEventsDisabled.delete(node), dispatchUpdate());
    }, [node, context]), React13.useEffect(() => {
      let handleUpdate = /* @__PURE__ */ __name13(() => force({}), "handleUpdate");
      return document.addEventListener(CONTEXT_UPDATE, handleUpdate), () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
  let context = React13.useContext(DismissableLayerContext), [node, setNode] = React13.useState(null);
  return React13.useEffect(() => {
    if (node)
      return context.dismissableSurfaces.add(node), () => {
        context.dismissableSurfaces.delete(node);
      };
  }, [node, context.dismissableSurfaces]), setNode;
}
__name13(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = /* @__PURE__ */ __name13(() => !0, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
  let {
    ownerDocument = globalThis?.document,
    deferPointerDownOutside = !1,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside = IS_TRUE
  } = args, handlePointerDownOutside = useCallbackRef(onPointerDownOutside), isPointerInsideReactTreeRef = React13.useRef(!1), isPointerDownOutsideRef = React13.useRef(!1), interceptedOutsideInteractionEventsRef = React13.useRef(/* @__PURE__ */ new Map()), handleClickRef = React13.useRef(() => {
  });
  return React13.useEffect(() => {
    function resetOutsideInteraction() {
      isPointerDownOutsideRef.current = !1, isDeferredPointerDownOutsideRef.current = !1, interceptedOutsideInteractionEventsRef.current.clear();
    }
    __name13(resetOutsideInteraction, "resetOutsideInteraction");
    function isOutsideInteractionIntercepted() {
      return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
    }
    __name13(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
    function handleInteractionCapture(event) {
      if (!isPointerDownOutsideRef.current)
        return;
      let target = event.target;
      target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)) || interceptedOutsideInteractionEventsRef.current.set(event.type, !0), event.type === "click" && window.setTimeout(() => {
        isPointerDownOutsideRef.current && handleClickRef.current();
      }, 0);
    }
    __name13(handleInteractionCapture, "handleInteractionCapture");
    function handleInteractionBubble(event) {
      isPointerDownOutsideRef.current && interceptedOutsideInteractionEventsRef.current.set(event.type, !1);
    }
    __name13(handleInteractionBubble, "handleInteractionBubble");
    let handlePointerDown = /* @__PURE__ */ __name13((event) => {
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
        if (__name13(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent"), !shouldHandlePointerDownOutside(event.target)) {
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
    onPointerDownCapture: /* @__PURE__ */ __name13(() => isPointerInsideReactTreeRef.current = !0, "onPointerDownCapture")
  };
}
__name13(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
  let handleFocusOutside = useCallbackRef(onFocusOutside), isFocusInsideReactTreeRef = React13.useRef(!1);
  return React13.useEffect(() => {
    let handleFocus = /* @__PURE__ */ __name13((event) => {
      event.target && !isFocusInsideReactTreeRef.current && handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, {
        discrete: !1
      });
    }, "handleFocus");
    return ownerDocument.addEventListener("focusin", handleFocus), () => ownerDocument.removeEventListener("focusin", handleFocus);
  }, [ownerDocument, handleFocusOutside]), {
    onFocusCapture: /* @__PURE__ */ __name13(() => isFocusInsideReactTreeRef.current = !0, "onFocusCapture"),
    onBlurCapture: /* @__PURE__ */ __name13(() => isFocusInsideReactTreeRef.current = !1, "onBlurCapture")
  };
}
__name13(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
  let event = new CustomEvent(CONTEXT_UPDATE);
  document.dispatchEvent(event);
}
__name13(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
  let target = detail.originalEvent.target, event = new CustomEvent(name, { bubbles: !1, cancelable: !0, detail });
  handler && target.addEventListener(name, handler, { once: !0 }), discrete ? dispatchDiscreteCustomEvent(target, event) : target.dispatchEvent(event);
}
__name13(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");

// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var React14 = __toESM(require("react"), 1);
var import_jsx_runtime7 = require("react/jsx-runtime"), __defProp15 = Object.defineProperty, __name14 = (target, value) => __defProp15(target, "name", { value, configurable: !0 }), AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount", AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount", EVENT_OPTIONS = { bubbles: !1, cancelable: !0 }, FocusScope = /* @__PURE__ */ React14.forwardRef(
  /* @__PURE__ */ __name14(function(props, forwardedRef) {
    let {
      loop = !1,
      trapped = !1,
      onMountAutoFocus: onMountAutoFocusProp,
      onUnmountAutoFocus: onUnmountAutoFocusProp,
      ...scopeProps
    } = props, [container, setContainer] = React14.useState(null), onMountAutoFocus = useCallbackRef(onMountAutoFocusProp), onUnmountAutoFocus = useCallbackRef(onUnmountAutoFocusProp), lastFocusedElementRef = React14.useRef(null), composedRefs = useComposedRefs(forwardedRef, setContainer), focusScope = React14.useRef({
      paused: !1,
      pause() {
        this.paused = !0;
      },
      resume() {
        this.paused = !1;
      }
    }).current;
    React14.useEffect(() => {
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
        __name14(handleFocusIn2, "handleFocusIn"), __name14(handleFocusOut2, "handleFocusOut"), __name14(handleMutations2, "handleMutations"), document.addEventListener("focusin", handleFocusIn2), document.addEventListener("focusout", handleFocusOut2);
        let mutationObserver = new MutationObserver(handleMutations2);
        return container && mutationObserver.observe(container, { childList: !0, subtree: !0 }), () => {
          document.removeEventListener("focusin", handleFocusIn2), document.removeEventListener("focusout", handleFocusOut2), mutationObserver.disconnect();
        };
      }
    }, [trapped, container, focusScope.paused]), React14.useEffect(() => {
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
    let handleKeyDown = React14.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Primitive.div, { tabIndex: -1, ...scopeProps, ref: composedRefs, onKeyDown: handleKeyDown });
  }, "FocusScope")
);
function focusFirst(candidates, { select = !1 } = {}) {
  let previouslyFocusedElement = document.activeElement;
  for (let candidate of candidates)
    if (focus(candidate, { select }), document.activeElement !== previouslyFocusedElement) return;
}
__name14(focusFirst, "focusFirst");
function getTabbableEdges(container) {
  let candidates = getTabbableCandidates(container), first = findVisible(candidates, container), last = findVisible(candidates.reverse(), container);
  return [first, last];
}
__name14(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
  let nodes = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name14((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes.push(walker.currentNode);
  return nodes;
}
__name14(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
  let canUseCheckVisibility = typeof container.checkVisibility == "function" && container.checkVisibility({ checkVisibilityCSS: !0 });
  for (let element of elements)
    if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: !0 }) : isHidden(element, { upTo: container })))
      return element;
}
__name14(findVisible, "findVisible");
function isHidden(node, { upTo }) {
  if (getComputedStyle(node).visibility === "hidden") return !0;
  for (; node; ) {
    if (upTo !== void 0 && node === upTo) return !1;
    if (getComputedStyle(node).display === "none") return !0;
    node = node.parentElement;
  }
  return !1;
}
__name14(isHidden, "isHidden");
function isSelectableInput(element) {
  return element instanceof HTMLInputElement && "select" in element;
}
__name14(isSelectableInput, "isSelectableInput");
function focus(element, { select = !1 } = {}) {
  if (element && element.focus) {
    let previouslyFocusedElement = document.activeElement;
    element.focus({ preventScroll: !0 }), element !== previouslyFocusedElement && isSelectableInput(element) && select && element.select();
  }
}
__name14(focus, "focus");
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
__name14(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
  let updatedArray = [...array], index2 = updatedArray.indexOf(item);
  return index2 !== -1 && updatedArray.splice(index2, 1), updatedArray;
}
__name14(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name14(removeLinks, "removeLinks");

// node_modules/@radix-ui/react-portal/dist/index.mjs
var React15 = __toESM(require("react"), 1), ReactDOM2 = __toESM(require("react-dom"), 1);
var import_jsx_runtime8 = require("react/jsx-runtime"), __defProp16 = Object.defineProperty, __name15 = (target, value) => __defProp16(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React15.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React15.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM2.createPortal(/* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var React16 = __toESM(require("react"), 1), __defProp17 = Object.defineProperty, __name16 = (target, value) => __defProp17(target, "name", { value, configurable: !0 }), count2 = 0, guards = null;
function FocusGuards(props) {
  return useFocusGuards(), props.children;
}
__name16(FocusGuards, "FocusGuards");
function useFocusGuards() {
  React16.useEffect(() => {
    guards || (guards = { start: createFocusGuard(), end: createFocusGuard() });
    let { start, end } = guards;
    return document.body.firstElementChild !== start && document.body.insertAdjacentElement("afterbegin", start), document.body.lastElementChild !== end && document.body.insertAdjacentElement("beforeend", end), count2++, () => {
      count2 === 1 && (guards?.start.remove(), guards?.end.remove(), guards = null), count2 = Math.max(0, count2 - 1);
    };
  }, []);
}
__name16(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
  let element = document.createElement("span");
  return element.setAttribute("data-radix-focus-guard", ""), element.tabIndex = 0, element.style.outline = "none", element.style.opacity = "0", element.style.position = "fixed", element.style.pointerEvents = "none", element;
}
__name16(createFocusGuard, "createFocusGuard");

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
var React26 = __toESM(require("react"));

// node_modules/react-remove-scroll/dist/es2015/UI.js
var React19 = __toESM(require("react"));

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
var React17 = __toESM(require("react"));
var useIsomorphicLayoutEffect = typeof window < "u" ? React17.useLayoutEffect : React17.useEffect, currentValues = /* @__PURE__ */ new WeakMap();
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
var React18 = __toESM(require("react")), SideCar = function(_a) {
  var sideCar = _a.sideCar, rest = __rest(_a, ["sideCar"]);
  if (!sideCar)
    throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var Target = sideCar.read();
  if (!Target)
    throw new Error("Sidecar medium not found");
  return React18.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = !0;
function exportSidecar(medium, exported) {
  return medium.useMedium(exported), SideCar;
}

// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {
}, RemoveScroll = React19.forwardRef(function(props, parentRef) {
  var ref = React19.useRef(null), _a = React19.useState({
    onScrollCapture: nothing,
    onWheelCapture: nothing,
    onTouchMoveCapture: nothing
  }), callbacks = _a[0], setCallbacks = _a[1], forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, ["forwardProps", "children", "className", "removeScrollBar", "enabled", "shards", "sideCar", "noRelative", "noIsolation", "inert", "allowPinchZoom", "as", "gapMode"]), SideCar2 = sideCar, containerRef = useMergeRefs([ref, parentRef]), containerProps = __assign(__assign({}, rest), callbacks);
  return React19.createElement(
    React19.Fragment,
    null,
    enabled && React19.createElement(SideCar2, { sideCar: effectCar, removeScrollBar, shards, noRelative, noIsolation, inert, setCallbacks, allowPinchZoom: !!allowPinchZoom, lockRef: ref, gapMode }),
    forwardProps ? React19.cloneElement(React19.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : React19.createElement(Container, __assign({}, containerProps, { className, ref: containerRef }), children)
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
var React25 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React21 = __toESM(require("react"));

// node_modules/react-style-singleton/dist/es2015/hook.js
var React20 = __toESM(require("react"));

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
    React20.useEffect(function() {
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
  React21.useEffect(function() {
    return document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString()), function() {
      var newCounter = getCurrentUseCounter() - 1;
      newCounter <= 0 ? document.body.removeAttribute(lockAttribute) : document.body.setAttribute(lockAttribute, newCounter.toString());
    };
  }, []);
}, RemoveScrollBar = function(_a) {
  var noRelative = _a.noRelative, noImportant = _a.noImportant, _b = _a.gapMode, gapMode = _b === void 0 ? "margin" : _b;
  useLockAttribute();
  var gap = React21.useMemo(function() {
    return getGapWidth(gapMode);
  }, [gapMode]);
  return React21.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, noImportant ? "" : "!important") });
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
  var shouldPreventQueue = React25.useRef([]), touchStartRef = React25.useRef([0, 0]), activeAxis = React25.useRef(), id = React25.useState(idCounter++)[0], Style2 = React25.useState(styleSingleton)[0], lastProps = React25.useRef(props);
  React25.useEffect(function() {
    lastProps.current = props;
  }, [props]), React25.useEffect(function() {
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
  var shouldCancelEvent = React25.useCallback(function(event, parent) {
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
  }, []), shouldPrevent = React25.useCallback(function(_event) {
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
  }, []), shouldCancel = React25.useCallback(function(name, delta, target, should) {
    var event = { name, delta, target, should, shadowParent: getOutermostShadowParent(target) };
    shouldPreventQueue.current.push(event), setTimeout(function() {
      shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
        return e !== event;
      });
    }, 1);
  }, []), scrollTouchStart = React25.useCallback(function(event) {
    touchStartRef.current = getTouchXY(event), activeAxis.current = void 0;
  }, []), scrollWheel = React25.useCallback(function(event) {
    shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []), scrollTouchMove = React25.useCallback(function(event) {
    shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []);
  React25.useEffect(function() {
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
  return React25.createElement(
    React25.Fragment,
    null,
    inert ? React25.createElement(Style2, { styles: generateStyle(id) }) : null,
    removeScrollBar ? React25.createElement(RemoveScrollBar, { noRelative: props.noRelative, gapMode: props.gapMode }) : null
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
var ReactRemoveScroll = React26.forwardRef(function(props, ref) {
  return React26.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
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

// node_modules/@radix-ui/react-checkbox/dist/index.mjs
var dist_exports = {};
__export(dist_exports, {
  Checkbox: () => Checkbox,
  CheckboxIndicator: () => CheckboxIndicator,
  Indicator: () => CheckboxIndicator,
  Root: () => Checkbox,
  createCheckboxScope: () => createCheckboxScope,
  unstable_BubbleInput: () => CheckboxBubbleInput,
  unstable_CheckboxBubbleInput: () => CheckboxBubbleInput,
  unstable_CheckboxProvider: () => CheckboxProvider,
  unstable_CheckboxTrigger: () => CheckboxTrigger,
  unstable_Provider: () => CheckboxProvider,
  unstable_Trigger: () => CheckboxTrigger
});
var React28 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-size/dist/index.mjs
var React27 = __toESM(require("react"), 1);
var __defProp18 = Object.defineProperty, __name17 = (target, value) => __defProp18(target, "name", { value, configurable: !0 });
function useSize(element) {
  let [size4, setSize] = React27.useState(void 0);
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
__name17(useSize, "useSize");

// node_modules/@radix-ui/react-checkbox/dist/index.mjs
var import_jsx_runtime9 = require("react/jsx-runtime"), __defProp19 = Object.defineProperty, __name18 = (target, value) => __defProp19(target, "name", { value, configurable: !0 }), CHECKBOX_NAME = "Checkbox", [createCheckboxContext, createCheckboxScope] = createContextScope(CHECKBOX_NAME), [CheckboxProviderImpl, useCheckboxContext] = createCheckboxContext(CHECKBOX_NAME);
function CheckboxProvider(props) {
  let {
    __scopeCheckbox,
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
    caller: CHECKBOX_NAME
  }), [control, setControl] = React28.useState(null), [bubbleInput, setBubbleInput] = React28.useState(null), hasConsumerStoppedPropagationRef = React28.useRef(!1), [userInteractionCount, onUserInteraction] = React28.useReducer(
    (count3) => count3 + 1,
    0
  ), isFormControl = control ? !!form || !!control.closest("form") : (
    // We set this to true by default so that events bubble to forms without JS (SSR)
    !0
  ), context = {
    checked,
    disabled,
    setChecked,
    control,
    setControl,
    name,
    form,
    value,
    hasConsumerStoppedPropagationRef,
    userInteractionCount,
    onUserInteraction,
    required,
    defaultChecked: isIndeterminate(defaultChecked) ? !1 : defaultChecked,
    isFormControl,
    bubbleInput,
    setBubbleInput
  };
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
    CheckboxProviderImpl,
    {
      scope: __scopeCheckbox,
      ...context,
      children: isFunction2(internal_do_not_use_render) ? internal_do_not_use_render(context) : children
    }
  );
}
__name18(CheckboxProvider, "CheckboxProvider");
var TRIGGER_NAME = "CheckboxTrigger", CheckboxTrigger = /* @__PURE__ */ React28.forwardRef(
  /* @__PURE__ */ __name18(function({ __scopeCheckbox, onKeyDown, onClick, ...checkboxProps }, forwardedRef) {
    let {
      control,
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
    } = useCheckboxContext(TRIGGER_NAME, __scopeCheckbox), composedRefs = useComposedRefs(forwardedRef, setControl), initialCheckedStateRef = React28.useRef(checked);
    return React28.useEffect(() => {
      let form = control?.form;
      if (form) {
        let reset = /* @__PURE__ */ __name18(() => setChecked(initialCheckedStateRef.current), "reset");
        return form.addEventListener("reset", reset), () => form.removeEventListener("reset", reset);
      }
    }, [control, setChecked]), /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      Primitive.button,
      {
        type: "button",
        role: "checkbox",
        "aria-checked": isIndeterminate(checked) ? "mixed" : checked,
        "aria-required": required,
        "data-state": getState(checked),
        "data-disabled": disabled ? "" : void 0,
        disabled,
        value,
        ...checkboxProps,
        ref: composedRefs,
        onKeyDown: composeEventHandlers(onKeyDown, (event) => {
          event.key === "Enter" && event.preventDefault();
        }),
        onClick: composeEventHandlers(onClick, (event) => {
          onUserInteraction(), setChecked((prevChecked) => isIndeterminate(prevChecked) ? !0 : !prevChecked), bubbleInput && isFormControl && (hasConsumerStoppedPropagationRef.current = event.isPropagationStopped(), hasConsumerStoppedPropagationRef.current || event.stopPropagation());
        })
      }
    );
  }, "CheckboxTrigger")
), Checkbox = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let {
      __scopeCheckbox,
      name,
      checked,
      defaultChecked,
      required,
      disabled,
      value,
      onCheckedChange,
      form,
      ...checkboxProps
    } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      CheckboxProvider,
      {
        __scopeCheckbox,
        checked,
        defaultChecked,
        disabled,
        required,
        onCheckedChange,
        name,
        form,
        value,
        internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            CheckboxTrigger,
            {
              ...checkboxProps,
              ref: forwardedRef,
              __scopeCheckbox
            }
          ),
          isFormControl && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
            CheckboxBubbleInput,
            {
              __scopeCheckbox
            }
          )
        ] })
      }
    );
  }, "Checkbox")
), INDICATOR_NAME = "CheckboxIndicator", CheckboxIndicator = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function(props, forwardedRef) {
    let { __scopeCheckbox, forceMount, ...indicatorProps } = props, context = useCheckboxContext(INDICATOR_NAME, __scopeCheckbox);
    return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      Presence,
      {
        present: forceMount || isIndeterminate(context.checked) || context.checked === !0,
        children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          Primitive.span,
          {
            "data-state": getState(context.checked),
            "data-disabled": context.disabled ? "" : void 0,
            ...indicatorProps,
            ref: forwardedRef,
            style: { pointerEvents: "none", ...props.style }
          }
        )
      }
    );
  }, "CheckboxIndicator")
), BUBBLE_INPUT_NAME = "CheckboxBubbleInput", CheckboxBubbleInput = /* @__PURE__ */ React28.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name18(function({ __scopeCheckbox, onClick, ...props }, forwardedRef) {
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
    } = useCheckboxContext(BUBBLE_INPUT_NAME, __scopeCheckbox), composedRefs = useComposedRefs(forwardedRef, setBubbleInput), controlSize = useSize(control), shouldStopClickPropagationRef = React28.useRef(!1), prevCheckedRef = React28.useRef(checked), prevUserInteractionCountRef = React28.useRef(userInteractionCount);
    React28.useEffect(() => {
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
        input.indeterminate = isIndeterminate(checked), setChecked.call(input, isIndeterminate(checked) ? !1 : checked), input.dispatchEvent(event), shouldStopClickPropagationRef.current = !1;
      }
    }, [bubbleInput, checked, hasConsumerStoppedPropagationRef, userInteractionCount]);
    let defaultCheckedRef = React28.useRef(isIndeterminate(checked) ? !1 : checked);
    return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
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
  }, "CheckboxBubbleInput")
);
function isFunction2(value) {
  return typeof value == "function";
}
__name18(isFunction2, "isFunction");
function isIndeterminate(checked) {
  return checked === "indeterminate";
}
__name18(isIndeterminate, "isIndeterminate");
function getState(checked) {
  return isIndeterminate(checked) ? "indeterminate" : checked ? "checked" : "unchecked";
}
__name18(getState, "getState");

// node_modules/@radix-ui/react-menu/dist/index.mjs
var React34 = __toESM(require("react"), 1);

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
), Root = Arrow;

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
            Root,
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
var Root2 = Popper, Anchor = PopperAnchor, Content = PopperContent, Arrow3 = PopperArrow;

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

// node_modules/@radix-ui/react-menu/dist/index.mjs
var import_jsx_runtime13 = require("react/jsx-runtime"), __defProp24 = Object.defineProperty, __name23 = (target, value) => __defProp24(target, "name", { value, configurable: !0 }), SELECTION_KEYS = ["Enter", " "], FIRST_KEYS = ["ArrowDown", "PageUp", "Home"], LAST_KEYS = ["ArrowUp", "PageDown", "End"], FIRST_LAST_KEYS = [...FIRST_KEYS, ...LAST_KEYS], SUB_OPEN_KEYS = {
  ltr: [...SELECTION_KEYS, "ArrowRight"],
  rtl: [...SELECTION_KEYS, "ArrowLeft"]
}, SUB_CLOSE_KEYS = {
  ltr: ["ArrowLeft"],
  rtl: ["ArrowRight"]
}, MENU_NAME = "Menu", [Collection2, useCollection2, createCollectionScope2] = createCollection(MENU_NAME), [createMenuContext, createMenuScope] = createContextScope(MENU_NAME, [
  createCollectionScope2,
  createPopperScope,
  createRovingFocusGroupScope
]), usePopperScope = createPopperScope(), useRovingFocusGroupScope = createRovingFocusGroupScope(), [MenuProvider, useMenuContext] = createMenuContext(MENU_NAME), [MenuRootProvider, useMenuRootContext] = createMenuContext(MENU_NAME), Menu = /* @__PURE__ */ __name23((props) => {
  let { __scopeMenu, open = !1, children, dir, onOpenChange, modal = !0 } = props, popperScope = usePopperScope(__scopeMenu), [content, setContent] = React34.useState(null), isUsingKeyboardRef = React34.useRef(!1), handleOpenChange = useCallbackRef(onOpenChange), direction = useDirection(dir);
  return React34.useEffect(() => {
    let handleKeyDown = /* @__PURE__ */ __name23(() => {
      isUsingKeyboardRef.current = !0, document.addEventListener("pointerdown", handlePointer, { capture: !0, once: !0 }), document.addEventListener("pointermove", handlePointer, { capture: !0, once: !0 });
    }, "handleKeyDown"), handlePointer = /* @__PURE__ */ __name23(() => isUsingKeyboardRef.current = !1, "handlePointer");
    return document.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => {
      document.removeEventListener("keydown", handleKeyDown, { capture: !0 }), document.removeEventListener("pointerdown", handlePointer, { capture: !0 }), document.removeEventListener("pointermove", handlePointer, { capture: !0 });
    };
  }, []), React34.useEffect(() => {
    if (!open)
      return;
    let handleBlur = /* @__PURE__ */ __name23(() => handleOpenChange(!1), "handleBlur");
    return window.addEventListener("blur", handleBlur), () => window.removeEventListener("blur", handleBlur);
  }, [open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Root2, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
        MenuRootProvider,
        {
          scope: __scopeMenu,
          onClose: React34.useCallback(() => handleOpenChange(!1), [handleOpenChange]),
          isUsingKeyboardRef,
          dir: direction,
          modal,
          children
        }
      )
    }
  ) });
}, "Menu"), MenuAnchor = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, ...anchorProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "MenuAnchor")
), PORTAL_NAME = "MenuPortal", [PortalProvider, usePortalContext] = createMenuContext(PORTAL_NAME, {
  forceMount: void 0
}), MenuPortal = /* @__PURE__ */ __name23((props) => {
  let { __scopeMenu, forceMount, children, container } = props, context = useMenuContext(PORTAL_NAME, __scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PortalProvider, { scope: __scopeMenu, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "MenuPortal"), CONTENT_NAME2 = "MenuContent", [MenuContentProvider, useMenuContentContext] = createMenuContext(CONTENT_NAME2), MenuContent = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME2, props.__scopeMenu), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useMenuContext(CONTENT_NAME2, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME2, props.__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: rootContext.modal ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(MenuRootContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(MenuRootContentNonModal, { ...contentProps, ref: forwardedRef }) }) }) });
  }, "MenuContent")
), MenuRootContentModal = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let context = useMenuContext(CONTENT_NAME2, props.__scopeMenu), ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return React34.useEffect(() => {
      let content = ref.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), MenuRootContentNonModal = /* @__PURE__ */ React34.forwardRef(/* @__PURE__ */ __name23(function(props, forwardedRef) {
  let context = useMenuContext(CONTENT_NAME2, props.__scopeMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "MenuRootContentNonModal")), Slot = createSlot("MenuContent.ScrollLock"), MenuContentImpl = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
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
    } = props, context = useMenuContext(CONTENT_NAME2, __scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME2, __scopeMenu), popperScope = usePopperScope(__scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), getItems = useCollection2(__scopeMenu), [currentItemId, setCurrentItemId] = React34.useState(null), contentRef = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef, context.onContentChange), timerRef = React34.useRef(0), searchRef = React34.useRef(""), pointerGraceTimerRef = React34.useRef(0), pointerGraceIntentRef = React34.useRef(null), pointerDirRef = React34.useRef("right"), lastPointerXRef = React34.useRef(0), ScrollLockWrapper = disableOutsideScroll ? Combination_default : React34.Fragment, scrollLockWrapperProps = disableOutsideScroll ? { as: Slot, allowPinchZoom: !0 } : void 0, handleTypeaheadSearch = /* @__PURE__ */ __name23((key) => {
      let search = searchRef.current + key, items = getItems().filter((item) => !item.disabled), currentItem = document.activeElement, currentMatch = items.find((item) => item.ref.current === currentItem)?.textValue, values = items.map((item) => item.textValue), nextMatch = getNextMatch(values, search, currentMatch), newItem = items.find((item) => item.textValue === nextMatch)?.ref.current;
      (/* @__PURE__ */ __name23((function updateSearch(value) {
        searchRef.current = value, window.clearTimeout(timerRef.current), value !== "" && (timerRef.current = window.setTimeout(() => updateSearch(""), 1e3));
      }), "updateSearch"))(search), newItem && setTimeout(() => newItem.focus());
    }, "handleTypeaheadSearch");
    React34.useEffect(() => () => window.clearTimeout(timerRef.current), []), useFocusGuards();
    let isPointerMovingToSubmenu = React34.useCallback((event) => pointerDirRef.current === pointerGraceIntentRef.current?.side && isPointerInGraceArea(event, pointerGraceIntentRef.current?.area), []);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      MenuContentProvider,
      {
        scope: __scopeMenu,
        searchRef,
        onItemEnter: React34.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        onItemLeave: React34.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) || (contentRef.current?.focus(), setCurrentItemId(null));
          },
          [isPointerMovingToSubmenu]
        ),
        onTriggerLeave: React34.useCallback(
          (event) => {
            isPointerMovingToSubmenu(event) && event.preventDefault();
          },
          [isPointerMovingToSubmenu]
        ),
        pointerGraceTimerRef,
        onPointerGraceIntentChange: React34.useCallback((intent) => {
          pointerGraceIntentRef.current = intent;
        }, []),
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(ScrollLockWrapper, { ...scrollLockWrapperProps, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          FocusScope,
          {
            asChild: !0,
            trapped: trapFocus,
            onMountAutoFocus: composeEventHandlers(onOpenAutoFocus, (event) => {
              event.preventDefault(), contentRef.current?.focus({ preventScroll: !0 });
            }),
            onUnmountAutoFocus: onCloseAutoFocus,
            children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
              DismissableLayer,
              {
                asChild: !0,
                disableOutsidePointerEvents,
                onEscapeKeyDown,
                onPointerDownOutside,
                onFocusOutside,
                onInteractOutside,
                onDismiss,
                children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
                    children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), MenuGroup = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, ...groupProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.div, { role: "group", ...groupProps, ref: forwardedRef });
  }, "MenuGroup")
), MenuLabel = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, ...labelProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Primitive.div, { ...labelProps, ref: forwardedRef });
  }, "MenuLabel")
), ITEM_NAME2 = "MenuItem", ITEM_SELECT = "menu.itemSelect", MenuItem = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { disabled = !1, onSelect, ...itemProps } = props, ref = React34.useRef(null), rootContext = useMenuRootContext(ITEM_NAME2, props.__scopeMenu), contentContext = useMenuContentContext(ITEM_NAME2, props.__scopeMenu), composedRefs = useComposedRefs(forwardedRef, ref), isPointerDownRef = React34.useRef(!1), handleSelect = /* @__PURE__ */ __name23(() => {
      let menuItem = ref.current;
      if (!disabled && menuItem) {
        let itemSelectEvent = new CustomEvent(ITEM_SELECT, { bubbles: !0, cancelable: !0 });
        menuItem.addEventListener(ITEM_SELECT, (event) => onSelect?.(event), { once: !0 }), dispatchDiscreteCustomEvent(menuItem, itemSelectEvent), itemSelectEvent.defaultPrevented ? isPointerDownRef.current = !1 : rootContext.onClose();
      }
    }, "handleSelect");
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), MenuItemImpl = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, disabled = !1, textValue, ...itemProps } = props, contentContext = useMenuContentContext(ITEM_NAME2, __scopeMenu), rovingFocusGroupScope = useRovingFocusGroupScope(__scopeMenu), ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref), [isFocused, setIsFocused] = React34.useState(!1), [textContent, setTextContent] = React34.useState("");
    return React34.useEffect(() => {
      let menuItem = ref.current;
      menuItem && setTextContent((menuItem.textContent ?? "").trim());
    }, [itemProps.children]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Collection2.ItemSlot,
      {
        scope: __scopeMenu,
        disabled,
        textValue: textValue ?? textContent,
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Item, { asChild: !0, ...rovingFocusGroupScope, focusable: !disabled, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), MenuCheckboxItem = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { checked = !1, onCheckedChange, ...checkboxItemProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      MenuItem,
      {
        role: "menuitemcheckbox",
        "aria-checked": isIndeterminate2(checked) ? "mixed" : checked,
        ...checkboxItemProps,
        ref: forwardedRef,
        "data-state": getCheckedState(checked),
        onSelect: composeEventHandlers(
          checkboxItemProps.onSelect,
          () => onCheckedChange?.(isIndeterminate2(checked) ? !0 : !checked),
          { checkForDefaultPrevented: !1 }
        )
      }
    ) });
  }, "MenuCheckboxItem")
), RADIO_GROUP_NAME = "MenuRadioGroup", [RadioGroupProvider, useRadioGroupContext] = createMenuContext(
  RADIO_GROUP_NAME,
  { value: void 0, onValueChange: /* @__PURE__ */ __name23(() => {
  }, "onValueChange") }
), MenuRadioGroup = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { value, onValueChange, ...groupProps } = props, handleValueChange = useCallbackRef(onValueChange);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(RadioGroupProvider, { scope: props.__scopeMenu, value, onValueChange: handleValueChange, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(MenuGroup, { ...groupProps, ref: forwardedRef }) });
  }, "MenuRadioGroup")
), RADIO_ITEM_NAME = "MenuRadioItem", MenuRadioItem = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { value, ...radioItemProps } = props, context = useRadioGroupContext(RADIO_ITEM_NAME, props.__scopeMenu), checked = value === context.value;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(ItemIndicatorProvider, { scope: props.__scopeMenu, checked, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), MenuItemIndicator = /* @__PURE__ */ React34.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, forceMount, ...itemIndicatorProps } = props, indicatorContext = useItemIndicatorContext(ITEM_INDICATOR_NAME, __scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Presence,
      {
        present: forceMount || isIndeterminate2(indicatorContext.checked) || indicatorContext.checked === !0,
        children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), MenuSeparator = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, ...separatorProps } = props;
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      Primitive.div,
      {
        role: "separator",
        "aria-orientation": "horizontal",
        ...separatorProps,
        ref: forwardedRef
      }
    );
  }, "MenuSeparator")
), MenuArrow = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let { __scopeMenu, ...arrowProps } = props, popperScope = usePopperScope(__scopeMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "MenuArrow")
), SUB_NAME = "MenuSub", [MenuSubProvider, useMenuSubContext] = createMenuContext(SUB_NAME), MenuSub = /* @__PURE__ */ __name23((props) => {
  let { __scopeMenu, children, open = !1, onOpenChange } = props, parentMenuContext = useMenuContext(SUB_NAME, __scopeMenu), popperScope = usePopperScope(__scopeMenu), [trigger, setTrigger] = React34.useState(null), [content, setContent] = React34.useState(null), handleOpenChange = useCallbackRef(onOpenChange);
  return React34.useEffect(() => (parentMenuContext.open === !1 && handleOpenChange(!1), () => handleOpenChange(!1)), [parentMenuContext.open, handleOpenChange]), /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Root2, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    MenuProvider,
    {
      scope: __scopeMenu,
      open,
      onOpenChange: handleOpenChange,
      content,
      onContentChange: setContent,
      children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
}, "MenuSub"), SUB_TRIGGER_NAME = "MenuSubTrigger", MenuSubTrigger = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let context = useMenuContext(SUB_TRIGGER_NAME, props.__scopeMenu), rootContext = useMenuRootContext(SUB_TRIGGER_NAME, props.__scopeMenu), subContext = useMenuSubContext(SUB_TRIGGER_NAME, props.__scopeMenu), contentContext = useMenuContentContext(SUB_TRIGGER_NAME, props.__scopeMenu), openTimerRef = React34.useRef(null), { pointerGraceTimerRef, onPointerGraceIntentChange } = contentContext, scope = { __scopeMenu: props.__scopeMenu }, clearOpenTimer = React34.useCallback(() => {
      openTimerRef.current && window.clearTimeout(openTimerRef.current), openTimerRef.current = null;
    }, []);
    React34.useEffect(() => clearOpenTimer, [clearOpenTimer]), React34.useEffect(() => {
      let pointerGraceTimer = pointerGraceTimerRef.current;
      return () => {
        window.clearTimeout(pointerGraceTimer), onPointerGraceIntentChange(null);
      };
    }, [pointerGraceTimerRef, onPointerGraceIntentChange]);
    let composedRefs = useComposedRefs(forwardedRef, subContext.onTriggerChange);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(MenuAnchor, { asChild: !0, ...scope, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
), SUB_CONTENT_NAME = "MenuSubContent", MenuSubContent = /* @__PURE__ */ React34.forwardRef(
  /* @__PURE__ */ __name23(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME2, props.__scopeMenu), { forceMount = portalContext.forceMount, align = "start", ...subContentProps } = props, context = useMenuContext(CONTENT_NAME2, props.__scopeMenu), rootContext = useMenuRootContext(CONTENT_NAME2, props.__scopeMenu), subContext = useMenuSubContext(SUB_CONTENT_NAME, props.__scopeMenu), ref = React34.useRef(null), composedRefs = useComposedRefs(forwardedRef, ref);
    return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection2.Provider, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(Collection2.Slot, { scope: props.__scopeMenu, children: /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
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
__name23(getOpenState, "getOpenState");
function isIndeterminate2(checked) {
  return checked === "indeterminate";
}
__name23(isIndeterminate2, "isIndeterminate");
function getCheckedState(checked) {
  return isIndeterminate2(checked) ? "indeterminate" : checked ? "checked" : "unchecked";
}
__name23(getCheckedState, "getCheckedState");
function focusFirst3(candidates) {
  let PREVIOUSLY_FOCUSED_ELEMENT = document.activeElement;
  for (let candidate of candidates)
    if (candidate === PREVIOUSLY_FOCUSED_ELEMENT || (candidate.focus(), document.activeElement !== PREVIOUSLY_FOCUSED_ELEMENT)) return;
}
__name23(focusFirst3, "focusFirst");
function wrapArray2(array, startIndex) {
  return array.map((_, index2) => array[(startIndex + index2) % array.length]);
}
__name23(wrapArray2, "wrapArray");
function getNextMatch(values, search, currentMatch) {
  let normalizedSearch = search.length > 1 && Array.from(search).every((char) => char === search[0]) ? search[0] : search, currentMatchIndex = currentMatch ? values.indexOf(currentMatch) : -1, wrappedValues = wrapArray2(values, Math.max(currentMatchIndex, 0));
  normalizedSearch.length === 1 && (wrappedValues = wrappedValues.filter((v) => v !== currentMatch));
  let nextMatch = wrappedValues.find(
    (value) => value.toLowerCase().startsWith(normalizedSearch.toLowerCase())
  );
  return nextMatch !== currentMatch ? nextMatch : void 0;
}
__name23(getNextMatch, "getNextMatch");
function isPointInPolygon(point, polygon) {
  let { x, y } = point, inside = !1;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    let ii = polygon[i], jj = polygon[j], xi = ii.x, yi = ii.y, xj = jj.x, yj = jj.y;
    yi > y != yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi && (inside = !inside);
  }
  return inside;
}
__name23(isPointInPolygon, "isPointInPolygon");
function isPointerInGraceArea(event, area) {
  if (!area) return !1;
  let cursorPos = { x: event.clientX, y: event.clientY };
  return isPointInPolygon(cursorPos, area);
}
__name23(isPointerInGraceArea, "isPointerInGraceArea");
function whenMouse(handler) {
  return (event) => event.pointerType === "mouse" ? handler(event) : void 0;
}
__name23(whenMouse, "whenMouse");
var Root32 = Menu, Anchor2 = MenuAnchor, Portal3 = MenuPortal, Content2 = MenuContent, Group = MenuGroup, Label = MenuLabel, Item2 = MenuItem, CheckboxItem = MenuCheckboxItem, RadioGroup = MenuRadioGroup, RadioItem = MenuRadioItem, ItemIndicator = MenuItemIndicator, Separator = MenuSeparator, Arrow22 = MenuArrow, Sub = MenuSub, SubTrigger = MenuSubTrigger, SubContent = MenuSubContent;

// node_modules/@radix-ui/react-dropdown-menu/dist/index.mjs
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
  Root: () => Root22,
  Separator: () => Separator2,
  Sub: () => Sub2,
  SubContent: () => SubContent2,
  SubTrigger: () => SubTrigger2,
  Trigger: () => Trigger,
  createDropdownMenuScope: () => createDropdownMenuScope
});
var React35 = __toESM(require("react"), 1);
var import_jsx_runtime14 = require("react/jsx-runtime"), __defProp25 = Object.defineProperty, __name24 = (target, value) => __defProp25(target, "name", { value, configurable: !0 }), DROPDOWN_MENU_NAME = "DropdownMenu", [createDropdownMenuContext, createDropdownMenuScope] = createContextScope(
  DROPDOWN_MENU_NAME,
  [createMenuScope]
), useMenuScope = createMenuScope(), [DropdownMenuProvider, useDropdownMenuContext] = createDropdownMenuContext(DROPDOWN_MENU_NAME), DropdownMenu = /* @__PURE__ */ __name24((props) => {
  let {
    __scopeDropdownMenu,
    children,
    dir,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, menuScope = useMenuScope(__scopeDropdownMenu), triggerRef = React35.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DROPDOWN_MENU_NAME
  });
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
    DropdownMenuProvider,
    {
      scope: __scopeDropdownMenu,
      triggerId: useId(),
      triggerRef,
      contentId: useId(),
      open,
      onOpenChange: setOpen,
      onOpenToggle: React35.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Root32, { ...menuScope, open, onOpenChange: setOpen, dir, modal, children })
    }
  );
}, "DropdownMenu"), TRIGGER_NAME2 = "DropdownMenuTrigger", DropdownMenuTrigger = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDropdownMenu, disabled = !1, ...triggerProps } = props, context = useDropdownMenuContext(TRIGGER_NAME2, __scopeDropdownMenu), menuScope = useMenuScope(__scopeDropdownMenu), composedRefs = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Anchor2, { asChild: !0, ...menuScope, children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), DropdownMenuPortal = /* @__PURE__ */ __name24((props) => {
  let { __scopeDropdownMenu, ...portalProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Portal3, { ...menuScope, ...portalProps });
}, "DropdownMenuPortal"), CONTENT_NAME3 = "DropdownMenuContent", DropdownMenuContent = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...contentProps } = props, context = useDropdownMenuContext(CONTENT_NAME3, __scopeDropdownMenu), menuScope = useMenuScope(__scopeDropdownMenu), hasInteractedOutsideRef = React35.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
), DropdownMenuGroup = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...groupProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Group, { ...menuScope, ...groupProps, ref: forwardedRef });
  }, "DropdownMenuGroup")
), DropdownMenuLabel = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...labelProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Label, { ...menuScope, ...labelProps, ref: forwardedRef });
  }, "DropdownMenuLabel")
), DropdownMenuItem = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...itemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Item2, { ...menuScope, ...itemProps, ref: forwardedRef });
  }, "DropdownMenuItem")
), DropdownMenuCheckboxItem = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...checkboxItemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(CheckboxItem, { ...menuScope, ...checkboxItemProps, ref: forwardedRef });
}, "DropdownMenuCheckboxItem")), DropdownMenuRadioGroup = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...radioGroupProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(RadioGroup, { ...menuScope, ...radioGroupProps, ref: forwardedRef });
}, "DropdownMenuRadioGroup")), DropdownMenuRadioItem = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...radioItemProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(RadioItem, { ...menuScope, ...radioItemProps, ref: forwardedRef });
}, "DropdownMenuRadioItem")), DropdownMenuItemIndicator = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...itemIndicatorProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(ItemIndicator, { ...menuScope, ...itemIndicatorProps, ref: forwardedRef });
}, "DropdownMenuItemIndicator")), DropdownMenuSeparator = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...separatorProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Separator, { ...menuScope, ...separatorProps, ref: forwardedRef });
}, "DropdownMenuSeparator")), DropdownMenuArrow = /* @__PURE__ */ React35.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name24(function(props, forwardedRef) {
    let { __scopeDropdownMenu, ...arrowProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
    return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Arrow22, { ...menuScope, ...arrowProps, ref: forwardedRef });
  }, "DropdownMenuArrow")
), DropdownMenuSub = /* @__PURE__ */ __name24((props) => {
  let { __scopeDropdownMenu, children, open: openProp, onOpenChange, defaultOpen } = props, menuScope = useMenuScope(__scopeDropdownMenu), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: "DropdownMenuSub"
  });
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(Sub, { ...menuScope, open, onOpenChange: setOpen, children });
}, "DropdownMenuSub"), DropdownMenuSubTrigger = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...subTriggerProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(SubTrigger, { ...menuScope, ...subTriggerProps, ref: forwardedRef });
}, "DropdownMenuSubTrigger")), DropdownMenuSubContent = /* @__PURE__ */ React35.forwardRef(/* @__PURE__ */ __name24(function(props, forwardedRef) {
  let { __scopeDropdownMenu, ...subContentProps } = props, menuScope = useMenuScope(__scopeDropdownMenu);
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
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
}, "DropdownMenuSubContent")), Root22 = DropdownMenu, Trigger = DropdownMenuTrigger, Portal22 = DropdownMenuPortal, Content22 = DropdownMenuContent, Group2 = DropdownMenuGroup, Label2 = DropdownMenuLabel, Item22 = DropdownMenuItem, CheckboxItem2 = DropdownMenuCheckboxItem, RadioGroup2 = DropdownMenuRadioGroup, RadioItem2 = DropdownMenuRadioItem, ItemIndicator2 = DropdownMenuItemIndicator, Separator2 = DropdownMenuSeparator, Arrow23 = DropdownMenuArrow, Sub2 = DropdownMenuSub, SubTrigger2 = DropdownMenuSubTrigger, SubContent2 = DropdownMenuSubContent;

// node_modules/@radix-ui/react-popover/dist/index.mjs
var dist_exports7 = {};
__export(dist_exports7, {
  Anchor: () => Anchor22,
  Arrow: () => Arrow24,
  Close: () => Close,
  Content: () => Content23,
  Popover: () => Popover,
  PopoverAnchor: () => PopoverAnchor,
  PopoverArrow: () => PopoverArrow,
  PopoverClose: () => PopoverClose,
  PopoverContent: () => PopoverContent,
  PopoverPortal: () => PopoverPortal,
  PopoverTrigger: () => PopoverTrigger,
  Portal: () => Portal4,
  Root: () => Root23,
  Trigger: () => Trigger2,
  createPopoverScope: () => createPopoverScope
});
var React36 = __toESM(require("react"), 1);
var import_jsx_runtime15 = require("react/jsx-runtime"), __defProp26 = Object.defineProperty, __name25 = (target, value) => __defProp26(target, "name", { value, configurable: !0 }), POPOVER_NAME = "Popover", [createPopoverContext, createPopoverScope] = createContextScope(POPOVER_NAME, [
  createPopperScope
]), usePopperScope2 = createPopperScope(), [PopoverProvider, usePopoverContext] = createPopoverContext(POPOVER_NAME), Popover = /* @__PURE__ */ __name25((props) => {
  let {
    __scopePopover,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !1
  } = props, popperScope = usePopperScope2(__scopePopover), triggerRef = React36.useRef(null), [hasCustomAnchor, setHasCustomAnchor] = React36.useState(!1), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: POPOVER_NAME
  });
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Root2, { ...popperScope, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...anchorProps } = props, context = usePopoverContext(ANCHOR_NAME2, __scopePopover), popperScope = usePopperScope2(__scopePopover), { onCustomAnchorAdd, onCustomAnchorRemove } = context;
    return React36.useEffect(() => (onCustomAnchorAdd(), () => onCustomAnchorRemove()), [onCustomAnchorAdd, onCustomAnchorRemove]), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Anchor, { ...popperScope, ...anchorProps, ref: forwardedRef });
  }, "PopoverAnchor")
), TRIGGER_NAME3 = "PopoverTrigger", PopoverTrigger = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...triggerProps } = props, context = usePopoverContext(TRIGGER_NAME3, __scopePopover), popperScope = usePopperScope2(__scopePopover), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef), trigger = /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
    return context.hasCustomAnchor ? trigger : /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Anchor, { asChild: !0, ...popperScope, children: trigger });
  }, "PopoverTrigger")
), PORTAL_NAME2 = "PopoverPortal", [PortalProvider2, usePortalContext2] = createPopoverContext(PORTAL_NAME2, {
  forceMount: void 0
}), PopoverPortal = /* @__PURE__ */ __name25((props) => {
  let { __scopePopover, forceMount, children, container } = props, context = usePopoverContext(PORTAL_NAME2, __scopePopover);
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(PortalProvider2, { scope: __scopePopover, forceMount, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Portal, { asChild: !0, container, children }) }) });
}, "PopoverPortal"), CONTENT_NAME4 = "PopoverContent", PopoverContent = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let portalContext = usePortalContext2(CONTENT_NAME4, props.__scopePopover), { forceMount = portalContext.forceMount, ...contentProps } = props, context = usePopoverContext(CONTENT_NAME4, props.__scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(PopoverContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(PopoverContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "PopoverContent")
), Slot2 = createSlot("PopoverContent.RemoveScroll"), PopoverContentModal = /* @__PURE__ */ React36.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let context = usePopoverContext(CONTENT_NAME4, props.__scopePopover), contentRef = React36.useRef(null), composedRefs = useComposedRefs(forwardedRef, contentRef), isRightClickOutsideRef = React36.useRef(!1);
    return React36.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Combination_default, { as: Slot2, allowPinchZoom: !0, children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let context = usePopoverContext(CONTENT_NAME4, props.__scopePopover), hasInteractedOutsideRef = React36.useRef(!1), hasPointerDownOutsideRef = React36.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
    } = props, context = usePopoverContext(CONTENT_NAME4, __scopePopover), popperScope = usePopperScope2(__scopePopover);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
            children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
), CLOSE_NAME = "PopoverClose", PopoverClose = /* @__PURE__ */ React36.forwardRef(
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...closeProps } = props, context = usePopoverContext(CLOSE_NAME, __scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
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
  /* @__PURE__ */ __name25(function(props, forwardedRef) {
    let { __scopePopover, ...arrowProps } = props, popperScope = usePopperScope2(__scopePopover);
    return /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(Arrow3, { ...popperScope, ...arrowProps, ref: forwardedRef });
  }, "PopoverArrow")
);
function getState2(open) {
  return open ? "open" : "closed";
}
__name25(getState2, "getState");
var Root23 = Popover, Anchor22 = PopoverAnchor, Trigger2 = PopoverTrigger, Portal4 = PopoverPortal, Content23 = PopoverContent, Close = PopoverClose, Arrow24 = PopoverArrow;

// node_modules/@radix-ui/react-switch/dist/index.mjs
var dist_exports8 = {};
__export(dist_exports8, {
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
var import_jsx_runtime16 = require("react/jsx-runtime"), __defProp27 = Object.defineProperty, __name26 = (target, value) => __defProp27(target, "name", { value, configurable: !0 }), SWITCH_NAME = "Switch", [createSwitchContext, createSwitchScope] = createContextScope(SWITCH_NAME), [SwitchProviderImpl, useSwitchContext] = createSwitchContext(SWITCH_NAME);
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
  return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(SwitchProviderImpl, { scope: __scopeSwitch, ...context, children: isFunction3(internal_do_not_use_render) ? internal_do_not_use_render(context) : children });
}
__name26(SwitchProvider, "SwitchProvider");
var TRIGGER_NAME4 = "SwitchTrigger", SwitchTrigger = /* @__PURE__ */ React37.forwardRef(
  /* @__PURE__ */ __name26(function({ __scopeSwitch, onClick, ...switchProps }, forwardedRef) {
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
    } = useSwitchContext(TRIGGER_NAME4, __scopeSwitch), composedRefs = useComposedRefs(forwardedRef, setControl), initialCheckedStateRef = React37.useRef(checked);
    return React37.useEffect(() => {
      let associatedForm = form ? control?.ownerDocument.getElementById(form) : control?.form;
      if (associatedForm instanceof HTMLFormElement) {
        let reset = /* @__PURE__ */ __name26(() => setChecked(initialCheckedStateRef.current), "reset");
        return associatedForm.addEventListener("reset", reset), () => associatedForm.removeEventListener("reset", reset);
      }
    }, [control, form, setChecked]), /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.button,
      {
        type: "button",
        role: "switch",
        "aria-checked": checked,
        "aria-required": required,
        "data-state": getState3(checked),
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
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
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
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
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
        internal_do_not_use_render: ({ isFormControl }) => /* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
            SwitchTrigger,
            {
              ...switchProps,
              ref: forwardedRef,
              __scopeSwitch
            }
          ),
          isFormControl && /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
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
  /* @__PURE__ */ __name26(function(props, forwardedRef) {
    let { __scopeSwitch, ...thumbProps } = props, context = useSwitchContext(THUMB_NAME, __scopeSwitch);
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      Primitive.span,
      {
        "data-state": getState3(context.checked),
        "data-disabled": context.disabled ? "" : void 0,
        ...thumbProps,
        ref: forwardedRef
      }
    );
  }, "SwitchThumb")
), BUBBLE_INPUT_NAME2 = "SwitchBubbleInput", SwitchBubbleInput = /* @__PURE__ */ React37.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name26(function({ __scopeSwitch, onClick, ...props }, forwardedRef) {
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
    return /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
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
__name26(isFunction3, "isFunction");
function getState3(checked) {
  return checked ? "checked" : "unchecked";
}
__name26(getState3, "getState");

// packages/dsh-vora/dsh/client.source.js
var import_react12 = require("react"), import_react_dom3 = require("react-dom");

// node_modules/@hugeicons/core-free-icons/dist/esm/ArrowDown01Icon.js
var ArrowDown01Icon = [
  ["path", { d: "M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Cancel01Icon.js
var Cancel01Icon = [
  ["path", { d: "M18 6L6.00081 17.9992M17.9992 18L6 6.00085", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Clock01Icon.js
var Clock01Icon = [
  ["circle", { cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 8V12L14 14", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ComputerIcon.js
var ComputerIcon = [
  ["path", { d: "M14 21H16M14 21C13.1716 21 12.5 20.3284 12.5 19.5V17L12 17M14 21H10M10 21H8M10 21C10.8284 21 11.5 20.3284 11.5 19.5V17L12 17M12 17V21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M16 3H8C5.17157 3 3.75736 3 2.87868 3.87868C2 4.75736 2 6.17157 2 9V11C2 13.8284 2 15.2426 2.87868 16.1213C3.75736 17 5.17157 17 8 17H16C18.8284 17 20.2426 17 21.1213 16.1213C22 15.2426 22 13.8284 22 11V9C22 6.17157 22 4.75736 21.1213 3.87868C20.2426 3 18.8284 3 16 3Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ComputerTerminal01Icon.js
var ComputerTerminal01Icon = [
  ["path", { d: "M7.5 7.5L8.72654 8.55719C9.24218 9.00163 9.5 9.22386 9.5 9.5C9.5 9.77614 9.24218 9.99836 8.72654 10.4428L7.5 11.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M11.5 12.5H15.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M12 21C15.7497 21 17.6246 21 18.9389 20.0451C19.3634 19.7367 19.7367 19.3634 20.0451 18.9389C21 17.6246 21 15.7497 21 12C21 8.25027 21 6.3754 20.0451 5.06107C19.7367 4.6366 19.3634 4.26331 18.9389 3.95491C17.6246 3 15.7497 3 12 3C8.25027 3 6.3754 3 5.06107 3.95491C4.6366 4.26331 4.26331 4.6366 3.95491 5.06107C3 6.3754 3 8.25027 3 12C3 15.7497 3 17.6246 3.95491 18.9389C4.26331 19.3634 4.6366 19.7367 5.06107 20.0451C6.3754 21 8.25027 21 12 21Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/File02Icon.js
var File02Icon = [
  ["path", { d: "M8 17H16", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 13H12", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M13 2.5V3C13 5.82843 13 7.24264 13.8787 8.12132C14.7574 9 16.1716 9 19 9H19.5M20 10.6569V14C20 17.7712 20 19.6569 18.8284 20.8284C17.6569 22 15.7712 22 12 22C8.22876 22 6.34315 22 5.17157 20.8284C4 19.6569 4 17.7712 4 14V9.45584C4 6.21082 4 4.58831 4.88607 3.48933C5.06508 3.26731 5.26731 3.06508 5.48933 2.88607C6.58831 2 8.21082 2 11.4558 2C12.1614 2 12.5141 2 12.8372 2.11401C12.9044 2.13772 12.9702 2.165 13.0345 2.19575C13.3436 2.34355 13.593 2.593 14.0919 3.09188L18.8284 7.82843C19.4065 8.40649 19.6955 8.69552 19.8478 9.06306C20 9.4306 20 9.83935 20 10.6569Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Folder02Icon.js
var Folder02Icon = [
  ["path", { d: "M2 19V7.54902C2 6.10516 2 5.38322 2.24332 4.81647C2.5467 4.10985 3.10985 3.5467 3.81647 3.24332C4.38322 3 5.09805 3 6.54902 3H7.04311C7.64819 3 8.22075 3.27394 8.60041 3.74509L10.4175 6M10.4175 6H16C17.4001 6 18.1002 6 18.635 6.27248C19.1054 6.51217 19.4878 6.89462 19.7275 7.36502C20 7.8998 20 8.59987 20 10V11M10.4175 6H7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3.15802 15.5144L3.45643 14.7717C4.19029 12.9449 4.55723 12.0316 5.3224 11.5158C6.08757 11 7.07557 11 9.05157 11H17.1119C19.8004 11 21.1446 11 21.7422 11.8787C22.3397 12.7575 21.8405 14.0002 20.842 16.4856L20.5436 17.2283C19.8097 19.0551 19.4428 19.9684 18.6776 20.4842C17.9124 21 16.9244 21 14.9484 21H6.88812C4.19961 21 2.85535 21 2.25782 20.1213C1.66029 19.2425 2.15953 17.9998 3.15802 15.5144Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Globe02Icon.js
var Globe02Icon = [
  ["circle", { cx: "12", cy: "12", r: "10", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z", stroke: "currentColor", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M21 15H3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }],
  ["path", { d: "M21 9H3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "3" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Image02Icon.js
var Image02Icon = [
  ["path", { d: "M3 16L7.46967 11.5303C7.80923 11.1908 8.26978 11 8.75 11C9.23022 11 9.69077 11.1908 10.0303 11.5303L14 15.5M15.5 17L14 15.5M21 16L18.5303 13.5303C18.1908 13.1908 17.7302 13 17.25 13C16.7698 13 16.3092 13.1908 15.9697 13.5303L14 15.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15.5 8C15.7761 8 16 7.77614 16 7.5C16 7.22386 15.7761 7 15.5 7M15.5 8C15.2239 8 15 7.77614 15 7.5C15 7.22386 15.2239 7 15.5 7M15.5 8V7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M3.69797 19.7472C2.5 18.3446 2.5 16.2297 2.5 12C2.5 7.77027 2.5 5.6554 3.69797 4.25276C3.86808 4.05358 4.05358 3.86808 4.25276 3.69797C5.6554 2.5 7.77027 2.5 12 2.5C16.2297 2.5 18.3446 2.5 19.7472 3.69797C19.9464 3.86808 20.1319 4.05358 20.302 4.25276C21.5 5.6554 21.5 7.77027 21.5 12C21.5 16.2297 21.5 18.3446 20.302 19.7472C20.1319 19.9464 19.9464 20.1319 19.7472 20.302C18.3446 21.5 16.2297 21.5 12 21.5C7.77027 21.5 5.6554 21.5 4.25276 20.302C4.05358 20.1319 3.86808 19.9464 3.69797 19.7472Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Key01Icon.js
var Key01Icon = [
  ["path", { d: "M15.5 14.5C18.8137 14.5 21.5 11.8137 21.5 8.5C21.5 5.18629 18.8137 2.5 15.5 2.5C12.1863 2.5 9.5 5.18629 9.5 8.5C9.5 9.38041 9.68962 10.2165 10.0303 10.9697L2.5 18.5V21.5H5.5V19.5H7.5V17.5H9.5L13.0303 13.9697C13.7835 14.3104 14.6196 14.5 15.5 14.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M17.5 6.5L16.5 7.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Login03Icon.js
var Login03Icon = [
  ["path", { d: "M6 18C6 18.4644 6 18.6965 6.022 18.8918C6.20482 20.5145 7.48545 21.7952 9.10814 21.978C9.30345 22 9.53562 22 9.99998 22H13C16.2998 22 17.9497 22 18.9749 20.9749C20 19.9498 20 18.2998 20 15L20 8.99998C20 5.70016 20 4.05024 18.9748 3.02512C17.9497 2 16.2998 2 13 2H9.99998C9.53563 2 9.30345 2 9.10814 2.02201C7.48545 2.20483 6.20482 3.48547 6.022 5.10816C6 5.30347 6 5.53565 6 6", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M4.07612 11.1183C4 11.3021 4 11.535 4 12.001C4 12.4669 4 12.6999 4.07612 12.8837C4.17761 13.1287 4.37229 13.3234 4.61732 13.4249C4.80109 13.501 5.03406 13.501 5.5 13.501H10.5C10.5002 15.2503 10.511 16.1299 11.0623 16.3858C11.0829 16.3954 11.1037 16.4042 11.1249 16.4124C11.7045 16.6353 12.3999 16.0139 13.7907 14.7711C15.2576 13.4602 15.9912 12.7851 16 11.957C15.9912 11.1289 15.2576 10.4538 13.7907 9.14301C12.3999 7.90018 11.7045 7.27876 11.1249 7.50171C11.1037 7.50985 11.0829 7.51869 11.0623 7.52822C10.5018 7.78844 10.5 8.69318 10.5 10.501H5.5C5.03406 10.501 4.80109 10.501 4.61732 10.5771C4.37229 10.6786 4.17761 10.8733 4.07612 11.1183Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Logout03Icon.js
var Logout03Icon = [
  ["path", { d: "M18 18C18 18.4644 18 18.6965 17.978 18.8918C17.7952 20.5145 16.5145 21.7952 14.8919 21.978C14.6965 22 14.4644 22 14 22H11C7.70017 22 6.05025 22 5.02513 20.9749C4 19.9498 4 18.2998 4 15L4.00001 8.99998C4.00001 5.70016 4.00003 4.05024 5.02514 3.02512C6.05027 2 7.70018 2 11 2H14C14.4644 2 14.6965 2 14.8919 2.02201C16.5145 2.20483 17.7952 3.48547 17.978 5.10816C18 5.30347 18 5.53565 18 6", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M8.07612 11.1183C8 11.3021 8 11.535 8 12.001C8 12.4669 8 12.6999 8.07612 12.8837C8.17761 13.1287 8.37229 13.3234 8.61732 13.4249C8.80109 13.501 9.03406 13.501 9.5 13.501H14.5C14.5002 15.2503 14.511 16.1299 15.0623 16.3858C15.0829 16.3954 15.1037 16.4042 15.1249 16.4124C15.7045 16.6353 16.3999 16.0139 17.7907 14.7711C19.2576 13.4602 19.9912 12.7851 20 11.957C19.9912 11.1289 19.2576 10.4538 17.7907 9.14301C16.3999 7.90018 15.7045 7.27876 15.1249 7.50171C15.1037 7.50985 15.0829 7.51869 15.0623 7.52822C14.5018 7.78844 14.5 8.69318 14.5 10.501H9.5C9.03406 10.501 8.80109 10.501 8.61732 10.5771C8.37229 10.6786 8.17761 10.8733 8.07612 11.1183Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/News01Icon.js
var News01Icon = [
  ["path", { d: "M10.5 8H18.5M10.5 12H13M18.5 12H16M10.5 16H13M18.5 16H16", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M7 7.5H6C4.11438 7.5 3.17157 7.5 2.58579 8.08579C2 8.67157 2 9.61438 2 11.5V18C2 19.3807 3.11929 20.5 4.5 20.5C5.88071 20.5 7 19.3807 7 18V7.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M16 3.5H11C10.07 3.5 9.60504 3.5 9.22354 3.60222C8.18827 3.87962 7.37962 4.68827 7.10222 5.72354C7 6.10504 7 6.57003 7 7.5V18C7 19.3807 5.88071 20.5 4.5 20.5H16C18.8284 20.5 20.2426 20.5 21.1213 19.6213C22 18.7426 22 17.3284 22 14.5V9.5C22 6.67157 22 5.25736 21.1213 4.37868C20.2426 3.5 18.8284 3.5 16 3.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/PaintBrush02Icon.js
var PaintBrush02Icon = [
  ["path", { d: "M4 5C4 4.25579 4 3.88369 4.08912 3.58019C4.30005 2.86183 4.86183 2.30005 5.58019 2.08912C5.88369 2 6.25579 2 7 2H14C14.7442 2 15.1163 2 15.4198 2.08912C16.1382 2.30005 16.7 2.86183 16.9109 3.58019C17 3.88369 17 4.25579 17 5C17 5.74421 17 6.11631 16.9109 6.41981C16.7 7.13817 16.1382 7.69995 15.4198 7.91088C15.1163 8 14.7442 8 14 8H7C6.25579 8 5.88369 8 5.58019 7.91088C4.86183 7.69995 4.30005 7.13817 4.08912 6.41981C4 6.11631 4 5.74421 4 5Z", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M12 17.5C12 17.0341 12 16.8011 12.0761 16.6173C12.1776 16.3723 12.3723 16.1776 12.6173 16.0761C12.8011 16 13.0341 16 13.5 16C13.9659 16 14.1989 16 14.3827 16.0761C14.6277 16.1776 14.8224 16.3723 14.9239 16.6173C15 16.8011 15 17.0341 15 17.5V20.5C15 20.9659 15 21.1989 14.9239 21.3827C14.8224 21.6277 14.6277 21.8224 14.3827 21.9239C14.1989 22 13.9659 22 13.5 22C13.0341 22 12.8011 22 12.6173 21.9239C12.3723 21.8224 12.1776 21.6277 12.0761 21.3827C12 21.1989 12 20.9659 12 20.5V17.5Z", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M17.249 5C18.1037 5 18.531 5 18.8681 5.15224C19.9978 5.6624 20.0005 6.86278 20.0005 8.00422C20.0005 8.96065 20.0005 9.43886 19.8701 9.84219C19.4513 11.1378 17.7387 11.768 16.0836 12.2373C14.9006 12.5727 14.3091 12.7404 13.9045 13.2756C13.5 13.8107 13.5 14.4389 13.5 15.6952V16", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Settings02Icon.js
var Settings02Icon = [
  ["path", { d: "M15.5 12C15.5 13.933 13.933 15.5 12 15.5C10.067 15.5 8.5 13.933 8.5 12C8.5 10.067 10.067 8.5 12 8.5C13.933 8.5 15.5 10.067 15.5 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M21.011 14.0965C21.5329 13.9558 21.7939 13.8854 21.8969 13.7508C22 13.6163 22 13.3998 22 12.9669V11.0332C22 10.6003 22 10.3838 21.8969 10.2493C21.7938 10.1147 21.5329 10.0443 21.011 9.90358C19.0606 9.37759 17.8399 7.33851 18.3433 5.40087C18.4817 4.86799 18.5509 4.60156 18.4848 4.44529C18.4187 4.28902 18.2291 4.18134 17.8497 3.96596L16.125 2.98673C15.7528 2.77539 15.5667 2.66972 15.3997 2.69222C15.2326 2.71472 15.0442 2.90273 14.6672 3.27873C13.208 4.73448 10.7936 4.73442 9.33434 3.27864C8.95743 2.90263 8.76898 2.71463 8.60193 2.69212C8.43489 2.66962 8.24877 2.77529 7.87653 2.98663L6.15184 3.96587C5.77253 4.18123 5.58287 4.28891 5.51678 4.44515C5.45068 4.6014 5.51987 4.86787 5.65825 5.4008C6.16137 7.3385 4.93972 9.37763 2.98902 9.9036C2.46712 10.0443 2.20617 10.1147 2.10308 10.2492C2 10.3838 2 10.6003 2 11.0332V12.9669C2 13.3998 2 13.6163 2.10308 13.7508C2.20615 13.8854 2.46711 13.9558 2.98902 14.0965C4.9394 14.6225 6.16008 16.6616 5.65672 18.5992C5.51829 19.1321 5.44907 19.3985 5.51516 19.5548C5.58126 19.7111 5.77092 19.8188 6.15025 20.0341L7.87495 21.0134C8.24721 21.2247 8.43334 21.3304 8.6004 21.3079C8.76746 21.2854 8.95588 21.0973 9.33271 20.7213C10.7927 19.2644 13.2088 19.2643 14.6689 20.7212C15.0457 21.0973 15.2341 21.2853 15.4012 21.3078C15.5682 21.3303 15.7544 21.2246 16.1266 21.0133L17.8513 20.034C18.2307 19.8187 18.4204 19.711 18.4864 19.5547C18.5525 19.3984 18.4833 19.132 18.3448 18.5991C17.8412 16.6616 19.0609 14.6226 21.011 14.0965Z", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ShuffleIcon.js
var ShuffleIcon = [
  ["path", { d: "M19.5576 4L20.4551 4.97574C20.8561 5.41165 21.0566 5.62961 20.9861 5.81481C20.9155 6 20.632 6 20.0649 6C18.7956 6 17.2771 5.79493 16.1111 6.4733C15.3903 6.89272 14.8883 7.62517 14.0392 9M3 18H4.58082C6.50873 18 7.47269 18 8.2862 17.5267C9.00708 17.1073 9.50904 16.3748 10.3582 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19.5576 20L20.4551 19.0243C20.8561 18.5883 21.0566 18.3704 20.9861 18.1852C20.9155 18 20.632 18 20.0649 18C18.7956 18 17.2771 18.2051 16.1111 17.5267C15.2976 17.0534 14.7629 16.1815 13.6935 14.4376L10.7038 9.5624C9.63441 7.81853 9.0997 6.9466 8.2862 6.4733C7.47269 6 6.50873 6 4.58082 6H3", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/SourceCodeIcon.js
var SourceCodeIcon = [
  ["path", { d: "M17 8L18.8398 9.85008C19.6133 10.6279 20 11.0168 20 11.5C20 11.9832 19.6133 12.3721 18.8398 13.1499L17 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M7 8L5.16019 9.85008C4.38673 10.6279 4 11.0168 4 11.5C4 11.9832 4.38673 12.3721 5.16019 13.1499L7 15", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M14.5 4L9.5 20", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Tick02Icon.js
var Tick02Icon = [
  ["path", { d: "M5 14L8.5 17.5L19 6.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/UserCircleIcon.js
var UserCircleIcon = [
  ["path", { d: "M15.5 10.5C15.5 8.567 13.933 7 12 7C10.067 7 8.5 8.567 8.5 10.5C8.5 12.433 10.067 14 12 14C13.933 14 15.5 12.433 15.5 10.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M18 20C18 16.6863 15.3137 14 12 14C8.68629 14 6 16.6863 6 20", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/UserIcon.js
var UserIcon = [
  ["path", { d: "M17 8.5C17 5.73858 14.7614 3.5 12 3.5C9.23858 3.5 7 5.73858 7 8.5C7 11.2614 9.23858 13.5 12 13.5C14.7614 13.5 17 11.2614 17 8.5Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M19 20.5C19 16.634 15.866 13.5 12 13.5C8.13401 13.5 5 16.634 5 20.5", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Video01Icon.js
var Video01Icon = [
  ["path", { d: "M2 11C2 7.70017 2 6.05025 3.02513 5.02513C4.05025 4 5.70017 4 9 4H10C13.2998 4 14.9497 4 15.9749 5.02513C17 6.05025 17 7.70017 17 11V13C17 16.2998 17 17.9497 15.9749 18.9749C14.9497 20 13.2998 20 10 20H9C5.70017 20 4.05025 20 3.02513 18.9749C2 17.9497 2 16.2998 2 13V11Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M17 8.90585L17.1259 8.80196C19.2417 7.05623 20.2996 6.18336 21.1498 6.60482C22 7.02628 22 8.42355 22 11.2181V12.7819C22 15.5765 22 16.9737 21.1498 17.3952C20.2996 17.8166 19.2417 16.9438 17.1259 15.198L17 15.0941", stroke: "currentColor", strokeLinecap: "round", strokeWidth: "1.5", key: "1" }],
  ["circle", { cx: "11.5", cy: "9.5", r: "1.5", stroke: "currentColor", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/ViewIcon.js
var ViewIcon = [
  ["path", { d: "M21.544 11.045C21.848 11.4713 22 11.6845 22 12C22 12.3155 21.848 12.5287 21.544 12.955C20.1779 14.8706 16.6892 19 12 19C7.31078 19 3.8221 14.8706 2.45604 12.955C2.15201 12.5287 2 12.3155 2 12C2 11.6845 2.15201 11.4713 2.45604 11.045C3.8221 9.12944 7.31078 5 12 5C16.6892 5 20.1779 9.12944 21.544 11.045Z", stroke: "currentColor", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M15 12C15 10.3431 13.6569 9 12 9C10.3431 9 9 10.3431 9 12C9 13.6569 10.3431 15 12 15C13.6569 15 15 13.6569 15 12Z", stroke: "currentColor", strokeWidth: "1.5", key: "1" }]
];

// node_modules/@hugeicons/core-free-icons/dist/esm/Wallet01Icon.js
var Wallet01Icon = [
  ["path", { d: "M14 3H5C3.89543 3 3 3.89543 3 5C3 6.10457 3.89543 7 5 7H18C18 6.07003 18 5.60504 17.8978 5.22354C17.6204 4.18827 16.8117 3.37962 15.7765 3.10222C15.395 3 14.93 3 14 3Z", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "0" }],
  ["path", { d: "M3 5V15C3 17.8284 3 19.2426 3.87868 20.1213C4.75736 21 6.17157 21 9 21H15C17.8284 21 19.2426 21 20.1213 20.1213C21 19.2426 21 17.8284 21 15V13C21 10.1716 21 8.75736 20.1213 7.87868C19.2426 7 17.8284 7 15 7H7", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "1" }],
  ["path", { d: "M21 12H19C18.535 12 18.3025 12 18.1118 12.0511C17.5941 12.1898 17.1898 12.5941 17.0511 13.1118C17 13.3025 17 13.535 17 14C17 14.465 17 14.6975 17.0511 14.8882C17.1898 15.4059 17.5941 15.8102 18.1118 15.9489C18.3025 16 18.535 16 19 16H21", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", strokeWidth: "1.5", key: "2" }]
];

// node_modules/@hugeicons/react/dist/esm/HugeiconsIcon.js
var import_react3 = require("react"), defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none"
}, HugeiconsIcon = (0, import_react3.forwardRef)(({ color = "currentColor", size: size4 = 24, strokeWidth, absoluteStrokeWidth = !1, className = "", altIcon, showAlt = !1, icon: icon4, primaryColor, secondaryColor, disableSecondaryOpacity = !1, ...rest }, ref) => {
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
  }, svgChildren = [...showAlt && altIcon ? altIcon : icon4].sort(([, a], [, b]) => {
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

// packages/dsh-vora/dsh/client.source.js
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// packages/dsh-vora/dsh/credit-iris.js
var import_react4 = require("react"), R = 11, OPEN = 4.6, COBALT_STOPS = [[0, "#f2f6ff"], [0.25, "#a9bbe6"], [0.62, "#1f2c4c"], [0.86, "#5d76ad"], [1, "#d3def6"]], hex = [...Array(6)].map((_, i) => {
  let a = (60 * i - 90) * Math.PI / 180;
  return [OPEN * Math.cos(a), OPEN * Math.sin(a)];
}), CUTS = hex.map(([x0, y0], i) => {
  let [x1, y1] = hex[(i + 1) % 6], length = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / length, dy = (y1 - y0) / length, b = x0 * dx + y0 * dy, s = -b + Math.sqrt(b * b - (x0 * x0 + y0 * y0 - R * R));
  return "M".concat(x0.toFixed(2), " ").concat(y0.toFixed(2), "L").concat((x0 + dx * s).toFixed(2), " ").concat((y0 + dy * s).toFixed(2));
}).join(""), POINTS = hex.map((point) => point.map((n) => n.toFixed(2)).join(",")).join(" ");
function CreditIris({ size: size4 = 15 }) {
  let id = (0, import_react4.useId)().replace(/:/g, "");
  return (0, import_react4.createElement)(
    "svg",
    { className: "vora-credit-iris", width: size4, height: size4, viewBox: "-12 -12 24 24", "aria-hidden": !0 },
    (0, import_react4.createElement)(
      "defs",
      null,
      (0, import_react4.createElement)(
        "radialGradient",
        { id: "".concat(id, "-metal"), cx: ".36", cy: ".3", r: ".75" },
        COBALT_STOPS.map(([offset4, color]) => (0, import_react4.createElement)("stop", { key: offset4, offset: offset4, stopColor: color }))
      ),
      (0, import_react4.createElement)(
        "mask",
        { id: "".concat(id, "-cut"), maskUnits: "userSpaceOnUse", x: -12, y: -12, width: 24, height: 24 },
        (0, import_react4.createElement)("rect", { x: -12, y: -12, width: 24, height: 24, fill: "#fff" }),
        (0, import_react4.createElement)("polygon", { points: POINTS, fill: "#000" }),
        (0, import_react4.createElement)("path", { d: CUTS, stroke: "#000", strokeWidth: 1.5, strokeLinecap: "round", fill: "none" })
      )
    ),
    (0, import_react4.createElement)("circle", { r: R, fill: "url(#".concat(id, "-metal)"), mask: "url(#".concat(id, "-cut)") }),
    (0, import_react4.createElement)("circle", { className: "vora-credit-iris-rim", r: 10.6, fill: "none", strokeWidth: 0.8 })
  );
}

// packages/dsh-vora/dsh/contract.js
var RPC_CHANNEL = "/dsh-vora", GATE_BOOT_ID = "vora-gate-boot", GATE_LIVE_FLAG = "__voraGateLive", GATE_OPEN_ATTRIBUTE = "data-vora-gate";

// packages/dsh-vora/dsh/menu-highlight.js
var MENU_ROW = "data-menu-row", ACTIVE = "data-menu-active", MOVE = "transform var(--pc-instant) var(--pc-ease-out), opacity var(--pc-instant) var(--pc-ease-out)", FADE_IN = "opacity var(--pc-instant) var(--pc-ease-out)", FADE_OUT = "opacity var(--pc-instant) var(--pc-ease-in)";
function attachMenuHighlight(panel, layer, { keyboardSource } = {}) {
  let view = panel.ownerDocument.defaultView, pointer = null, input = "keyboard", active = null, reduced = () => typeof view.matchMedia == "function" && view.matchMedia("(prefers-reduced-motion: reduce)").matches, rowCache = null, rows = () => rowCache ??= [...panel.querySelectorAll("[".concat(MENU_ROW, "]"))], eligible = (row) => !!(row?.isConnected && !row.hasAttribute("data-disabled")), place = (row) => {
    let p = panel.getBoundingClientRect(), r = row.getBoundingClientRect(), sx = panel.offsetWidth > 0 && p.width > 0 ? p.width / panel.offsetWidth : 1, sy = panel.offsetHeight > 0 && p.height > 0 ? p.height / panel.offsetHeight : 1;
    layer.style.width = "".concat(r.width / sx, "px"), layer.style.height = "".concat(r.height / sy, "px"), layer.style.transform = "translate(".concat((r.left - p.left) / sx - panel.clientLeft + panel.scrollLeft, "px, ").concat((r.top - p.top) / sy - panel.clientTop + panel.scrollTop, "px)");
  }, show = (target) => {
    if (target !== active) {
      if (active?.removeAttribute(ACTIVE), target?.setAttribute(ACTIVE, ""), !target) {
        layer.style.transition = FADE_OUT, layer.style.opacity = "0", active = null;
        return;
      }
      active || (layer.style.transition = "none", place(target), layer.style.opacity = "0", layer.offsetWidth), layer.style.transition = reduced() ? FADE_IN : MOVE, place(target), layer.style.opacity = "1", active = target;
    }
  }, nearest = (x, y) => {
    let p = panel.getBoundingClientRect();
    if (x < p.left || x > p.right || y < p.top || y > p.bottom) return null;
    let best = null, distance = 1 / 0;
    for (let row of rows()) {
      let r = row.getBoundingClientRect();
      if (r.height <= 0) continue;
      let d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
      d < distance && (distance = d, best = row);
    }
    return best;
  }, update = () => {
    let target = input === "pointer" && pointer ? nearest(pointer.x, pointer.y) : rows().find((row) => row.hasAttribute("data-highlighted")) ?? null;
    show(eligible(target) ? target : null);
  }, frame = 0, replace = !1, flush = () => {
    frame = 0, replace && active && (layer.style.transition = "none", place(active)), replace = !1, update();
  }, schedule = () => {
    frame || (frame = view.requestAnimationFrame(flush));
  }, onScroll = () => {
    replace = !0, schedule();
  }, onMove = (event) => {
    input = "pointer", pointer = { x: event.clientX, y: event.clientY }, schedule();
  }, onLeave = () => {
    pointer = null, input = "keyboard", update();
  }, onKey = () => {
    input = "keyboard", schedule();
  }, observer = new view.MutationObserver((records) => {
    records.some((record) => record.type === "childList") && (rowCache = null), (input === "keyboard" || !pointer || active && !active.isConnected) && update();
  });
  return observer.observe(panel, { subtree: !0, childList: !0, attributes: !0, attributeFilter: ["data-highlighted", "data-disabled"] }), panel.addEventListener("pointermove", onMove), panel.addEventListener("pointerleave", onLeave), panel.addEventListener("keydown", onKey, !0), keyboardSource?.addEventListener("keydown", onKey, !0), panel.addEventListener("scroll", onScroll, !0), schedule(), () => {
    active?.removeAttribute(ACTIVE), view.cancelAnimationFrame(frame), observer.disconnect(), panel.removeEventListener("pointermove", onMove), panel.removeEventListener("pointerleave", onLeave), panel.removeEventListener("keydown", onKey, !0), keyboardSource?.removeEventListener("keydown", onKey, !0), panel.removeEventListener("scroll", onScroll, !0);
  };
}

// packages/dsh-vora/dsh/avatar.js
var import_react5 = require("react");
var initial = (name) => Array.from(String(name ?? "").trim())[0]?.toUpperCase() ?? "?";
function usePicture(src) {
  let [shown, setShown] = (0, import_react5.useState)({ src: null, failed: !1 });
  return (0, import_react5.useEffect)(() => {
    if (!src) {
      setShown({ src: null, failed: !1 });
      return;
    }
    let live = !0, image = new Image();
    return image.src = src, image.decode().then(
      () => {
        live && setShown({ src, failed: !1 });
      },
      () => {
        live && setShown((now) => now.src ? now : { src: null, failed: !0 });
      }
    ), () => {
      live = !1;
    };
  }, [src]), { src: shown.src, waiting: !!src && shown.src === null && !shown.failed };
}
function Avatar({ account }) {
  let picture = usePicture(account?.avatar ?? null), face = picture.src ? (0, import_react5.createElement)("img", { className: "vora-account-picture", src: picture.src, alt: "", draggable: !1 }) : picture.waiting ? null : account ? initial(account.name) : (0, import_react5.createElement)(HugeiconsIcon, { icon: UserIcon, size: 15, strokeWidth: 1.5, absoluteStrokeWidth: !0, "aria-hidden": !0 });
  return (0, import_react5.createElement)("span", { className: "vora-account-avatar", "data-waiting": picture.waiting ? "" : void 0, "data-picture": picture.src ? "" : void 0, "aria-hidden": "true" }, face);
}

// packages/dsh-vora/dsh/deepseek-account.js
var IN_FLIGHT = /* @__PURE__ */ new Set(["initializing", "waiting-browser", "exchanging", "committing"]), unwrap = (reply) => {
  if (!reply?.ok) throw new Error(reply?.error?.message ?? "no reply");
  return reply.value;
};
function callbackOrigin() {
  let base = globalThis.__DSH_TRANSPORT__?.streamBaseUrl;
  return base === void 0 ? window.location.origin : new URL(base).origin;
}
function createDeepSeekAccount() {
  let state = { status: "unavailable", attempt: null, links: null, profile: null, balance: null, error: null }, source = null, generation = 0, listeners = /* @__PURE__ */ new Set(), publish = (next) => {
    state = { ...state, ...next };
    for (let listener of listeners) listener();
  }, client = () => source.accountUi.clientMetadata(source.locale());
  async function readDetails() {
    let current = ++generation, [profile, balance] = await Promise.all([
      source.remote.account.getProfile(client()).then(unwrap).catch(() => ({ status: "failed" })),
      source.remote.account.getBalance(client()).then(unwrap).catch(() => ({ status: "failed" }))
    ]);
    current !== generation || state.status !== "signed-in" || publish({
      profile: profile?.status === "ready" ? profile.value : "failed",
      balance: balance?.status === "ready" ? { wallets: balance.value, bonus: balance.bonusWallets } : "failed"
    });
  }
  function apply2(view) {
    let signedIn2 = view.status === "credential-stored", changed = signedIn2 !== (state.status === "signed-in"), attempt = view.attempt && IN_FLIGHT.has(view.attempt.phase) ? view.attempt : null, failed = view.attempt && ["expired", "failed"].includes(view.attempt.phase) ? view.attempt.phase : null;
    publish({
      status: signedIn2 ? "signed-in" : "signed-out",
      attempt,
      links: view.links,
      error: failed,
      ...changed ? { profile: null, balance: null } : {}
    }), signedIn2 && (changed || state.profile === null) && readDetails();
  }
  return {
    subscribe(listener) {
      return listeners.add(listener), () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    // Called once the remotes are injected; returns the stream's disposer.
    connect({ remote, accountUi, locale }) {
      source = { remote, accountUi, locale };
      let stream = remote.$stream({ name: "vora-deepseek-account", open: (signal) => remote.account.watch(signal), ended: () => new Error("account stream ended") }), open = !0;
      return (async () => {
        try {
          for await (let frame of stream) open && apply2(frame.value.state);
        } catch (error) {
          open && console.error("[dsh-vora] deepseek account stream", error);
        }
      })(), () => {
        open = !1, generation++, source = null, stream.dispose(), publish({ status: "unavailable", attempt: null });
      };
    },
    refresh() {
      source !== null && state.status === "signed-in" && readDetails();
    },
    async signIn() {
      if (!(source === null || state.attempt !== null)) {
        publish({ error: null });
        try {
          unwrap(await source.remote.account.startSignIn(client(), callbackOrigin(), "desktop"));
        } catch (error) {
          console.error("[dsh-vora] deepseek sign-in", error), publish({ error: "failed" });
        }
      }
    },
    async cancel() {
      source === null || state.attempt === null || await source.remote.account.cancelSignIn(state.attempt.id).catch(() => {
      });
    },
    async signOut() {
      source !== null && unwrap(await source.remote.account.signOut(client()));
    }
  };
}
function formatWallet(wallets) {
  if (!Array.isArray(wallets) || wallets.length === 0) return null;
  let sign = { CNY: "\xA5", USD: "$" };
  return wallets.map((wallet) => "".concat(sign[wallet.currency] ?? "", " ").concat(Number(wallet.balance).toFixed(2))).join(" \xB7 ");
}

// packages/dsh-vora/dsh/hero-start.js
var import_react7 = require("react"), import_react_dom2 = require("react-dom");
var HIDE_KEY = "dsh-vora.home-suggestions.hidden", BATCH = 4, TASKS = [
  { id: "watch-page", glyph: ViewIcon, label: "\u66FF\u6211\u76EF\u4F4F\u4E00\u4E2A\u7F51\u9875", prompt: "\u5E2E\u6211\u76EF\u4F4F\u4E00\u4E2A\u7F51\u9875\uFF0C\u6709\u6211\u5173\u5FC3\u7684\u53D8\u5316\u65F6\u63D0\u9192\u6211\u3002\u548C\u6211\u786E\u5B9A\u7F51\u5740\u3001\u5173\u6CE8\u70B9\u548C\u68C0\u67E5\u9891\u7387\u3002" },
  { id: "album-page", glyph: Image02Icon, label: "\u628A\u8FD9\u6279\u7167\u7247\u505A\u6210\u76F8\u518C\u9875", prompt: "\u7528\u6211\u7684\u7167\u7247\u505A\u4E00\u4E2A\u6F02\u4EAE\u3001\u65B9\u4FBF\u7FFB\u770B\u7684\u76F8\u518C\u7F51\u9875\uFF0C\u505A\u597D\u540E\u6253\u5F00\u7ED9\u6211\u770B\uFF0C\u4FDD\u7559\u539F\u56FE\u3002" },
  { id: "one-pager", glyph: File02Icon, label: "\u628A\u8FD9\u4E9B\u6750\u6599\u6C47\u603B\u6210\u4E00\u9875", prompt: "\u628A\u6211\u63D0\u4F9B\u7684\u6750\u6599\u6574\u7406\u6210\u4E00\u9875\uFF0C\u8BA9\u6211\u5FEB\u901F\u6293\u4F4F\u91CD\u70B9\u3002" },
  { id: "covers", glyph: PaintBrush02Icon, label: "\u505A\u4E00\u7EC4\u5C0F\u7EA2\u4E66\u5C01\u9762", prompt: "\u5E2E\u6211\u505A\u4E00\u7EC4\u5C0F\u7EA2\u4E66\u5C01\u9762\u3002\u5148\u95EE\u6211\u4E3B\u9898\u3001\u98CE\u683C\u548C\u5F20\u6570\uFF0C\u51FA\u56FE\u524D\u7ED9\u6211\u770B\u6587\u6848\u548C\u6784\u56FE\u65B9\u6848\u3002" },
  { id: "parse-link", glyph: Video01Icon, label: "\u89E3\u6790\u4E00\u6761\u89C6\u9891\u94FE\u63A5", prompt: "\u5E2E\u6211\u89E3\u6790\u4E00\u6761\u77ED\u89C6\u9891\u94FE\u63A5\uFF0C\u62FF\u5230\u65E0\u6C34\u5370\u7684\u89C6\u9891\u3001\u5C01\u9762\u548C\u6587\u6848\u3002\u5148\u95EE\u6211\u94FE\u63A5\u3002" },
  { id: "morning-brief", glyph: News01Icon, label: "\u5B9A\u5236\u6211\u7684\u6BCF\u65E5\u6668\u62A5", prompt: "\u5E2E\u6211\u8BBE\u7F6E\u6BCF\u65E5\u6668\u62A5\uFF0C\u548C\u6211\u786E\u5B9A\u5173\u6CE8\u7684\u5185\u5BB9\u548C\u63A5\u6536\u65F6\u95F4\u3002" },
  { id: "organize-folder", glyph: Folder02Icon, label: "\u628A\u4E00\u4E2A\u6587\u4EF6\u5939\u5F52\u7C7B\u6574\u7406", prompt: "\u5E2E\u6211\u6574\u7406\u4E00\u4E2A\u6587\u4EF6\u5939\uFF0C\u8BA9\u6587\u4EF6\u66F4\u5BB9\u6613\u627E\u3002\u5148\u548C\u6211\u786E\u5B9A\u6587\u4EF6\u5939\u53CA\u6574\u7406\u65B9\u6848\uFF0C\u4E0D\u5220\u9664\u6587\u4EF6\u3002" },
  { id: "routine", glyph: Clock01Icon, label: "\u6BCF\u5929\u66FF\u6211\u505A\u4E00\u4EF6\u4E8B", prompt: "\u6211\u60F3\u8BA9\u4F60\u6BCF\u5929\u5B9A\u65F6\u66FF\u6211\u505A\u4E00\u4EF6\u4E8B\u3002\u5148\u95EE\u6211\u662F\u4EC0\u4E48\u4E8B\u3001\u51E0\u70B9\u505A\u3001\u7ED3\u679C\u600E\u4E48\u7ED9\u6211\u3002" },
  { id: "expense", glyph: Wallet01Icon, label: "\u505A\u4E2A\u8BB0\u8D26\u5C0F\u5DE5\u5177", prompt: "\u5E2E\u6211\u505A\u4E2A\u9002\u5408\u81EA\u5DF1\u7684\u8BB0\u8D26\u5C0F\u5DE5\u5177\uFF0C\u529F\u80FD\u548C\u7528\u6CD5\u53EF\u4EE5\u4E00\u8D77\u804A\u804A\uFF0C\u505A\u597D\u540E\u7ED9\u6211\u8BD5\u7528\u3002" },
  { id: "explore-repo", glyph: SourceCodeIcon, label: "\u5E26\u6211\u4E86\u89E3\u8FD9\u4E2A\u9879\u76EE", prompt: "\u5E26\u6211\u4E86\u89E3\u5F53\u524D\u5DE5\u4F5C\u533A\u91CC\u7684\u9879\u76EE\uFF0C\u8BB2\u6E05\u5B83\u662F\u505A\u4EC0\u4E48\u7684\u3001\u600E\u4E48\u8FD0\u884C\uFF0C\u4EE5\u53CA\u503C\u5F97\u6DF1\u5165\u770B\u7684\u5730\u65B9\u3002" }
], hiddenPreference = {
  read() {
    try {
      return localStorage.getItem(HIDE_KEY) === "1";
    } catch {
      return !1;
    }
  },
  write() {
    try {
      localStorage.setItem(HIDE_KEY, "1");
    } catch {
    }
  }
};
function drawBatch(previous) {
  let shown = new Set(previous?.map((task) => task.id)), fresh = TASKS.filter((task) => !shown.has(task.id)), picked = [...fresh.length >= BATCH ? fresh : TASKS].sort(() => Math.random() - 0.5).slice(0, BATCH);
  return TASKS.filter((task) => picked.includes(task));
}
var icon = (glyph, size4 = 16) => (0, import_react7.createElement)(HugeiconsIcon, { icon: glyph, size: size4, strokeWidth: 1.5, absoluteStrokeWidth: !0, "aria-hidden": !0 });
function findInputBar() {
  let box = document.querySelector("[data-composer-seat] [data-chain-overlay-fallback] > div > :last-child");
  for (; box && getComputedStyle(box).display === "contents"; ) box = box.firstElementChild;
  return box;
}
function useInputBar() {
  let [bar, setBar] = (0, import_react7.useState)(findInputBar);
  return (0, import_react7.useEffect)(() => {
    let observer = new MutationObserver(() => setBar((current) => current?.isConnected ? current : findInputBar()));
    return observer.observe(document.body, { childList: !0, subtree: !0 }), setBar(findInputBar()), () => observer.disconnect();
  }, []), bar;
}
function useGlide() {
  let detach = (0, import_react7.useRef)(null);
  return (0, import_react7.useCallback)((node) => {
    detach.current?.(), detach.current = node ? attachMenuHighlight(node, node.querySelector(":scope > .vora-hero-glide")) : null;
  }, []);
}
function ModelWays({ ways }) {
  return (0, import_react7.createElement)(
    "div",
    { className: "vora-hero-ways", role: "group", "aria-label": "\u5148\u63A5\u4E00\u4E2A\u6A21\u578B" },
    (0, import_react7.createElement)("span", { className: "vora-hero-ways-lead" }, "\u5148\u63A5\u4E00\u4E2A\u6A21\u578B"),
    ways.map((way) => (0, import_react7.createElement)(
      "button",
      { key: way.id, type: "button", className: "vora-hero-way", "data-vora-glow": "", "aria-busy": way.busy || void 0, disabled: way.busy, onClick: way.run },
      icon(way.glyph, 16),
      (0, import_react7.createElement)("span", null, way.label),
      way.note ? (0, import_react7.createElement)("span", { className: "vora-hero-way-note" }, way.note) : null
    ))
  );
}
function Suggestions({ onPick, onHide }) {
  let [batch, setBatch] = (0, import_react7.useState)(() => drawBatch(null)), glide = useGlide();
  return (0, import_react7.createElement)(
    "div",
    { className: "vora-hero-suggestions" },
    (0, import_react7.createElement)(
      "div",
      { ref: glide, className: "vora-hero-tasks", role: "list", "aria-label": "\u53EF\u4EE5\u8FD9\u6837\u5F00\u59CB" },
      (0, import_react7.createElement)("span", { className: "vora-hero-glide", "aria-hidden": !0 }),
      batch.map((task) => (0, import_react7.createElement)(
        "button",
        { key: task.id, type: "button", role: "listitem", className: "vora-hero-task", [MENU_ROW]: "", "aria-description": task.prompt, onClick: () => onPick(task.prompt) },
        icon(task.glyph),
        (0, import_react7.createElement)("span", { className: "vora-hero-task-label" }, task.label)
      ))
    ),
    (0, import_react7.createElement)(
      "div",
      { className: "vora-hero-foot" },
      (0, import_react7.createElement)("button", { type: "button", className: "vora-hero-foot-action", onClick: () => setBatch(drawBatch) }, icon(ShuffleIcon, 12), "\u6362\u4E00\u6279"),
      (0, import_react7.createElement)("button", { type: "button", className: "vora-hero-foot-action", onClick: onHide }, icon(Cancel01Icon, 12), "\u4E0D\u518D\u663E\u793A")
    )
  );
}
function HeroStart({ readiness, useWays, fill }) {
  let { status } = (0, import_react7.useSyncExternalStore)(readiness.subscribe, readiness.getSnapshot), [hidden, setHidden] = (0, import_react7.useState)(hiddenPreference.read), bar = useInputBar(), ways = useWays();
  (0, import_react7.useEffect)(() => {
    readiness.load();
  }, [readiness]);
  let needsModel = status === "missing";
  if (bar === null || hidden && !needsModel) return null;
  let hide4 = () => {
    hiddenPreference.write(), setHidden(!0);
  };
  return (0, import_react_dom2.createPortal)((0, import_react7.createElement)(
    "div",
    { className: "vora-hero-start" },
    needsModel ? (0, import_react7.createElement)(ModelWays, { ways }) : null,
    hidden ? null : (0, import_react7.createElement)(Suggestions, { onPick: fill, onHide: hide4 })
  ), bar);
}
var MODEL_WAY_GLYPHS = { apiKey: Key01Icon, deepseek: UserCircleIcon, codex: ComputerTerminal01Icon };
function registerHeroStart(ctx, { readiness, useWays }) {
  ctx.slots.inject("conversation.hero.options", () => ctx.slots.register({
    name: "conversation.hero.options",
    id: "vora-hero-start",
    label: "\u9996\u9875\u63A8\u8350\u4E0E\u6A21\u578B\u63A5\u5165",
    inject: (sessionId) => ({ sessionId })
  }, ({ sessionId }) => (0, import_react7.createElement)(HeroStart, { readiness, useWays, fill: (prompt) => {
    let scope = ctx.sessions.scope(sessionId), input = scope?.get("conversation")?.input.for(scope);
    input !== void 0 && (input.setDraft(prompt), input.focus());
  } })));
}

// packages/dsh-vora/dsh/model-onboarding.js
var import_react9 = require("react"), STEPS = [{ id: "welcome-notice", order: -100 }, { id: "deepseek-official", order: 0 }], STEP_PRIORITY = -1, SETTINGS_SERVICES = ["configForms", "settingsScope"], DESKTOP_ONBOARDING = { name: "shell.overlay", id: "desktop-onboarding", priority: -1 };
function SkipStep({ complete }) {
  return (0, import_react9.useEffect)(() => {
    complete();
  }, [complete]), null;
}
var NoIntroduction = () => null;
function registerOnboarding(ctx, readiness) {
  ctx.slots.inject("settings.onboarding", function* () {
    for (let step of STEPS) yield ctx.slots.register({ name: "settings.onboarding", ...step, priority: STEP_PRIORITY }, SkipStep);
  }), ctx.slots.inject("shell.overlay", () => ctx.slots.register(DESKTOP_ONBOARDING, NoIntroduction));
  for (let settings of SETTINGS_SERVICES)
    ctx.inject(["remote", "remote.llm", "remote.credentials", "remote.session", settings], (sub) => {
      sub.effect(() => readiness.connect({
        llm: sub.remote.llm,
        credentials: sub.remote.credentials,
        session: sub.remote.session,
        describe: sub[settings].describe()
      }), "dsh-vora: model readiness source"), sub.effect(() => {
        let offs = [
          sub.remote.$on("llm/adapters-updated", readiness.load),
          sub.remote.$on("credentials/record-updated", readiness.load),
          sub.remote.$on("credentials/reference-updated", readiness.load),
          sub.remote.$on("settings/document-updated", readiness.load),
          sub.on("connection/reset", readiness.load)
        ];
        return () => {
          for (let off of offs) off();
        };
      }, "dsh-vora: model readiness refresh");
    });
}

// packages/dsh-vora/dsh/model-readiness.js
var ACCOUNT_PROVIDER = "deepseek-account", credentialRef = (provider) => "".concat(provider.toUpperCase().replace(/[^A-Z0-9]+/g, "_"), "_API_KEY");
function valueAt(value, path) {
  let node = value;
  for (let key of path) {
    if (typeof node != "object" || node === null) return;
    node = node[key];
  }
  return node;
}
function apiKeyEnvOf(namespace, path) {
  if (namespace === void 0) return;
  let ref = valueAt(namespace.value, path)?.apiKeyEnv;
  return typeof ref == "string" && ref.length > 0 ? ref : void 0;
}
function joinProviders(registered, declared, namespaces) {
  let active = new Set(registered.map((provider) => provider.id)), named = new Set(declared.map((entry) => entry.provider)), byNs = new Map(namespaces.map((view) => [view.ns, view])), rows = declared.map((entry) => ({
    provider: entry.provider,
    active: active.has(entry.provider),
    apiKeyEnv: apiKeyEnvOf(byNs.get(entry.settingsNs), entry.settingsPath)
  }));
  for (let provider of registered) named.has(provider.id) || rows.push({ provider: provider.id, active: !0, apiKeyEnv: void 0 });
  return rows;
}
var keyRefs = (rows) => [...new Set(rows.filter((row) => row.provider !== ACCOUNT_PROVIDER).map((row) => row.apiKeyEnv ?? credentialRef(row.provider)))], anyUsable = (rows, credentials, accountAvailable = !1) => rows.some((row) => row.active && (row.provider === ACCOUNT_PROVIDER ? accountAvailable : row.apiKeyEnv === void 0 || credentials[row.apiKeyEnv]?.configured === !0)), accountModelsListed = (catalog) => catalog.groups.some((group) => group.id === ACCOUNT_PROVIDER && group.models.length > 0), unwrap2 = (reply) => {
  if (!reply?.ok) throw new Error(reply?.error?.message ?? "no reply");
  return reply.value;
};
function createModelReadiness() {
  let state = { status: "loading" }, source = null, generation = 0, listeners = /* @__PURE__ */ new Set(), publish = (next) => {
    state = next;
    for (let listener of listeners) listener();
  };
  async function load() {
    if (source === null) return;
    let { llm, credentials, describe, session } = source, current = ++generation;
    try {
      let [registered, declared] = await Promise.all([llm.listProviders().then(unwrap2), llm.listConfigurableProviders().then(unwrap2), describe.ensure()]), view = describe.getSnapshot().view;
      if (view === void 0) throw new Error("settings unavailable");
      let rows = joinProviders(registered, declared, view.namespaces), refs = keyRefs(rows), [stored, accountAvailable] = await Promise.all([
        refs.length > 0 ? credentials.describe(refs).then(unwrap2) : {},
        rows.some((row) => row.active && row.provider === ACCOUNT_PROVIDER) ? session.modelCatalog().then(unwrap2).then(accountModelsListed) : !1
      ]);
      current === generation && publish({ status: anyUsable(rows, stored, accountAvailable) ? "ready" : "missing" });
    } catch (error) {
      if (current !== generation) return;
      console.error("[dsh-vora] model readiness", error), publish({ status: "unknown" });
    }
  }
  return {
    load,
    connect(remotes) {
      return source = remotes, load(), () => {
        source = null, generation++, publish({ status: "loading" });
      };
    },
    getSnapshot: () => state,
    subscribe(listener) {
      return listeners.add(listener), () => listeners.delete(listener);
    }
  };
}

// packages/dsh-vora/dsh/model-sources.js
var import_react10 = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
var SOURCES_SLOT = "vora.models.sources", SOURCE_ORDER = { deepseek: 10, codex: 20, antigravity: 25, vora: 30 }, icon2 = (glyph, size4 = 16) => (0, import_react10.createElement)(HugeiconsIcon, { icon: glyph, size: size4, strokeWidth: 1.5, absoluteStrokeWidth: !0, "aria-hidden": !0 });
function SourceRow({ mark, name, sub, status, action, children, initiallyOpen = !1 }) {
  let [open, setOpen] = (0, import_react10.useState)(initiallyOpen), detailsId = (0, import_react10.useId)(), [text, tone] = status, expandable = children != null && children !== !1, head = [
    (0, import_react10.createElement)("span", { key: "mark", className: "vora-source-mark", "aria-hidden": !0 }, mark),
    (0, import_react10.createElement)("span", { key: "name", className: "vora-source-name" }, (0, import_react10.createElement)("span", { className: "vora-source-title" }, name), sub ? (0, import_react10.createElement)("span", { className: "vora-source-sub" }, sub) : null),
    (0, import_react10.createElement)("span", { key: "status", className: "vora-source-status", "data-tone": tone }, (0, import_react10.createElement)("i", { "aria-hidden": !0 }), text),
    expandable ? (0, import_react10.createElement)("span", { key: "chevron", className: "vora-source-chevron", "aria-hidden": !0 }, icon2(ArrowDown01Icon, 14)) : null
  ];
  return (0, import_react10.createElement)(
    "div",
    { className: "vora-source", "data-open": open && expandable ? "" : void 0 },
    (0, import_react10.createElement)(
      "div",
      { className: "vora-source-row" },
      expandable ? (0, import_react10.createElement)("button", { type: "button", className: "vora-source-toggle", "aria-expanded": open, "aria-controls": detailsId, onClick: () => setOpen((value) => !value) }, head) : (0, import_react10.createElement)("div", { className: "vora-source-toggle" }, head),
      action ? (0, import_react10.createElement)(
        import_dsh_client_ui_primitives.Tooltip,
        { label: action.hint ?? "", side: "top", delayMs: 150, disabled: !action.hint },
        (0, import_react10.createElement)("button", {
          type: "button",
          className: "vora-source-action",
          "data-variant": action.primary ? "primary" : void 0,
          "aria-busy": action.busy || void 0,
          "aria-disabled": action.disabled || action.busy || void 0,
          onClick: () => {
            !action.disabled && !action.busy && action.run();
          }
        }, action.label)
      ) : null
    ),
    expandable && open ? (0, import_react10.createElement)("div", { id: detailsId, className: "vora-source-details" }, children) : null
  );
}
function Fact({ label, value }) {
  return (0, import_react10.createElement)(
    "div",
    { className: "vora-source-fact" },
    (0, import_react10.createElement)("span", { className: "vora-source-fact-label" }, label),
    (0, import_react10.createElement)("span", { className: "vora-source-fact-dots", "aria-hidden": !0 }),
    (0, import_react10.createElement)("span", { className: "vora-source-fact-value" }, value)
  );
}
function Meter({ label, usedPercent, note }) {
  let used = Math.max(0, Math.min(100, Math.round(usedPercent)));
  return (0, import_react10.createElement)(
    "div",
    { className: "vora-source-meter" },
    (0, import_react10.createElement)("div", { className: "vora-source-meter-head" }, (0, import_react10.createElement)("span", null, label), (0, import_react10.createElement)("span", null, note ? "\u5DF2\u7528 ".concat(used, "%\uFF0C").concat(note) : "\u5DF2\u7528 ".concat(used, "%"))),
    (0, import_react10.createElement)(
      "div",
      { className: "vora-source-meter-track", role: "progressbar", "aria-label": label, "aria-valuenow": used, "aria-valuemin": 0, "aria-valuemax": 100 },
      (0, import_react10.createElement)("span", { className: "vora-source-meter-fill", style: { width: "".concat(used, "%") } })
    )
  );
}
function SwitchRow({ label, note, checked, busy, onCheckedChange }) {
  let id = (0, import_react10.useId)();
  return (0, import_react10.createElement)(
    "div",
    { className: "vora-source-switch" },
    (0, import_react10.createElement)("label", { htmlFor: id, className: "vora-source-switch-text" }, label, note ? (0, import_react10.createElement)("span", { className: "vora-source-switch-note" }, note) : null),
    (0, import_react10.createElement)(
      dist_exports8.Root,
      { id, className: "vora-switch", checked, "aria-busy": busy || void 0, onCheckedChange: (value) => {
        busy || onCheckedChange(value);
      } },
      (0, import_react10.createElement)(dist_exports8.Thumb, { className: "vora-switch-thumb" })
    )
  );
}
var SHELL = Object.freeze({ SourceRow, Fact, Meter, SwitchRow });
function DeepSeekRow({ account, SourceRow: Row }) {
  let state = (0, import_react10.useSyncExternalStore)(account.subscribe, account.getSnapshot), [busy, setBusy] = (0, import_react10.useState)(!1);
  if ((0, import_react10.useEffect)(() => {
    account.refresh();
  }, [account]), state.status === "unavailable") return null;
  let signedIn2 = state.status === "signed-in", waiting = state.attempt !== null, profile = state.profile && state.profile !== "failed" ? state.profile : null, run = async (task) => {
    setBusy(!0);
    try {
      await task();
    } finally {
      setBusy(!1);
    }
  }, status = signedIn2 ? ["\u5DF2\u767B\u5F55", "ok"] : waiting ? ["\u7B49\u5F85\u6D4F\u89C8\u5668\u6388\u6743", "warn"] : state.error ? ["\u767B\u5F55\u6CA1\u6709\u5B8C\u6210", "warn"] : ["\u672A\u767B\u5F55", "off"], action = signedIn2 ? { label: "\u9000\u51FA\u767B\u5F55", busy, run: () => run(account.signOut) } : waiting ? { label: "\u53D6\u6D88", run: account.cancel } : { label: "\u767B\u5F55", primary: !0, run: account.signIn }, balance = state.balance === "failed" ? "\u6682\u65F6\u8BFB\u4E0D\u5230" : state.balance ? formatWallet(state.balance.wallets) ?? "\xA5 0.00" : "\u2026", bonus = state.balance && state.balance !== "failed" ? formatWallet(state.balance.bonus) : null, open = (url) => window.open(url, "_blank", "noopener");
  return (0, import_react10.createElement)(Row, {
    key: state.status,
    name: "DeepSeek \u8D26\u53F7",
    status,
    action,
    mark: signedIn2 ? (0, import_react10.createElement)(Avatar, { account: { name: profile?.name ?? profile?.contact ?? "D", avatar: profile?.avatarUrl ?? null } }) : icon2(UserCircleIcon),
    sub: signedIn2 ? [profile?.name ?? profile?.contact, "\u7528\u81EA\u5DF1\u8D26\u53F7\u7684\u989D\u5EA6"].filter(Boolean).join("\uFF0C") : "\u5728\u6D4F\u89C8\u5668\u91CC\u767B\u5F55 DeepSeek\uFF0C\u7528\u81EA\u5DF1\u8D26\u53F7\u7684\u6A21\u578B\u548C\u989D\u5EA6",
    initiallyOpen: signedIn2
  }, signedIn2 ? [
    (0, import_react10.createElement)(Fact, { key: "balance", label: "\u5145\u503C\u4F59\u989D", value: balance }),
    bonus ? (0, import_react10.createElement)(Fact, { key: "bonus", label: "\u8D60\u9001\u4F59\u989D", value: bonus }) : null,
    state.links ? (0, import_react10.createElement)(
      "div",
      { key: "links", className: "vora-source-links" },
      (0, import_react10.createElement)("button", { type: "button", className: "vora-source-link", onClick: () => open(state.links.usageUrl) }, "\u7528\u91CF\u660E\u7EC6"),
      (0, import_react10.createElement)("button", { type: "button", className: "vora-source-link", onClick: () => open(state.links.topUpUrl) }, "\u5145\u503C")
    ) : null
  ] : null);
}
function VoraRow({ session, SourceRow: Row }) {
  let state = (0, import_react10.useSyncExternalStore)(session.subscribe, session.getSnapshot), account = state.session?.status === "signed-in" ? state.session.account : null;
  return (0, import_react10.createElement)(Row, {
    mark: account ? (0, import_react10.createElement)(Avatar, { account }) : (0, import_react10.createElement)("span", { className: "vora-source-glyph" }, "V"),
    name: "Vora \u79EF\u5206",
    sub: "\u7528 Vora \u8D26\u53F7\u7684\u79EF\u5206\u8C03\u7528\u6A21\u578B",
    status: ["\u672A\u5F00\u653E", "off"],
    action: { label: "\u5F00\u901A", disabled: !0, hint: "\u6682\u672A\u5F00\u653E", run: () => {
    } }
  });
}
function SourcesList({ renderSlot }) {
  return (0, import_react10.createElement)(
    "section",
    { className: "vora-sources", "aria-labelledby": "vora-sources-title" },
    (0, import_react10.createElement)("h3", { id: "vora-sources-title", className: "vora-sources-title" }, "\u8D26\u53F7\u4E0E\u672C\u673A\u5F15\u64CE"),
    (0, import_react10.createElement)("div", { className: "vora-sources-list" }, renderSlot(SOURCES_SLOT, SHELL))
  );
}
function registerModelSources(ctx, { account, session }) {
  ctx.slots.inject("settings.models.footer", () => ctx.slots.register({
    name: "settings.models.footer",
    id: "vora-model-sources",
    label: "\u8D26\u53F7\u4E0E\u672C\u673A\u5F15\u64CE",
    children: { [SOURCES_SLOT]: { kind: "list", scope: "root" } }
  }, SourcesList)), ctx.slots.inject(SOURCES_SLOT, function* () {
    yield ctx.slots.register({ name: SOURCES_SLOT, id: "deepseek-account", order: SOURCE_ORDER.deepseek, label: "DeepSeek \u8D26\u53F7" }, (props) => (0, import_react10.createElement)(DeepSeekRow, { ...props, account })), yield ctx.slots.register({ name: SOURCES_SLOT, id: "vora-credits", order: SOURCE_ORDER.vora, label: "Vora \u79EF\u5206" }, (props) => (0, import_react10.createElement)(VoraRow, { ...props, session }));
  });
}

// packages/dsh-vora/dsh/session-store.js
var RequestError = class extends Error {
  constructor(message, { code = "failed", field = null } = {}) {
    super(message), this.code = code, this.field = field;
  }
};
function createCall(rpc) {
  return async (endpoint, payload = {}) => {
    let result = await rpc.call(RPC_CHANNEL, endpoint, payload);
    if (result?.ok === !0) return result.value;
    throw new RequestError(result?.error?.message || "\u767B\u5F55\u670D\u52A1\u6CA1\u6709\u54CD\u5E94\uFF0C\u8BF7\u91CD\u8BD5", { code: result?.error?.code, field: result?.error?.details?.field ?? null });
  };
}
function createSessionStore(call, { now = Date.now } = {}) {
  let state = { session: null, busy: null, error: null, sent: null, prompting: !1 }, action = null, latest = 0, listeners = /* @__PURE__ */ new Set(), set = (patch) => {
    state = { ...state, ...patch };
    for (let listener of listeners) listener();
  }, withSession = (session) => session?.status === "signed-in" ? { session, prompting: !1 } : { session }, failure = (error) => error instanceof RequestError ? { message: error.message, field: error.field } : { message: "\u8FDE\u4E0D\u4E0A Vora Agent \u7684\u672C\u5730\u670D\u52A1\uFF0C\u8BF7\u91CD\u8BD5", field: null }, read = async () => {
    if (action) return;
    let id = ++latest;
    try {
      let session = await call("session/get");
      id === latest && set({ ...withSession(session), ...state.session === null ? { error: null } : {} });
    } catch (error) {
      id === latest && state.session === null && set({ error: failure(error) });
    }
  }, act = async (busy, endpoint, payload, apply2 = withSession) => {
    if (action) return;
    action = busy;
    let id = ++latest;
    set({ busy, error: null });
    try {
      let value = await call(endpoint, payload);
      id === latest && set(apply2(value));
    } catch (error) {
      id === latest && set({ error: failure(error) });
    } finally {
      action = null, set({ busy: null });
    }
  };
  return {
    subscribe(listener) {
      return listeners.add(listener), () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    // Another window may have signed in or out meanwhile; a browser sign-in finishes in another app.
    refresh: read,
    sendCode: (email) => act("send-code", "session/send-code", { email }, () => ({ sent: { email, at: now() } })),
    signInWithCode: (email, code) => act("sign-in", "session/sign-in", { method: "email", email, code }),
    signInWithBrowser: (provider = null) => act(provider ?? "browser", "session/sign-in", { method: "browser", ...provider ? { provider } : {} }),
    reopen: () => act("reopen", "session/reopen", {}),
    cancel: () => act("cancel", "session/cancel", {}),
    signOut: () => act("sign-out", "session/sign-out", {}, (session) => ({ session, sent: null, prompting: !1 })),
    skip: () => act("skip", "session/skip", {}, (session) => ({ session, sent: null })),
    // A guest reaching something that needs the account; closing the stage again leaves them a guest.
    requestSignIn: () => {
      state.session?.status !== "signed-in" && !state.prompting && set({ prompting: !0, error: null });
    },
    // A browser sign-in still waiting is called off with it, so it cannot sign in behind the user's back.
    dismissSignIn: async () => {
      !state.prompting || action || (state.session?.waiting && await act("cancel", "session/cancel", {}), set({ prompting: !1, sent: null, error: null }));
    },
    // Back from the code step to the address.
    changeEmail: () => set({ sent: null, error: null }),
    clearError: () => {
      state.error && set({ error: null });
    }
  };
}

// packages/dsh-vora/dsh/stage-art.js
var STAGE_PORTRAIT_URL = "data:image/webp;base64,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";

// packages/dsh-vora/dsh/stage.js
var WORDMARK_SVG = '<svg viewBox="16 30 792 330" aria-hidden="true" focusable="false"><g fill="currentColor"><path fill="currentColor" d="M20 34 L74 34 L128 127.53 L182 34 L213 34 L143.5 154.38 L148.5 163.04 L223 34 L236 34 L128 221.06 Z M92.08 48 L163.92 48 L144.29 82 L111.71 82 Z"/><path fill="currentColor" fill-rule="evenodd" d="M224 127.53 A95.53 95.53 0 1 1 415.06 127.53 A95.53 95.53 0 1 1 224 127.53 Z M270 127.53 A49.53 49.53 0 1 0 369.06 127.53 A49.53 49.53 0 1 0 270 127.53 Z M358.28 54.66 A82.53 82.53 0 0 1 358.28 200.4 L354.21 192.75 A73.87 73.87 0 0 0 354.21 62.31 Z"/><path fill="currentColor" fill-rule="evenodd" d="M439.06 34 H505.06 A60 60 0 0 1 505.06 154 H439.06 Z M485.06 72 H505.06 A22 22 0 0 1 505.06 116 H485.06 Z"/><path fill="currentColor" d="M439.06 34 L485.06 34 L485.06 221.06 L439.06 221.06 Z M473.06 135 L525.06 135 L574.75 221.06 L522.75 221.06 Z"/><path fill="currentColor" d="M588.75 221.06 L642.75 221.06 L696.75 127.53 L750.75 221.06 L804.75 221.06 L696.75 34 Z M660.83 207.06 L732.67 207.06 L713.04 173.06 L680.46 173.06 Z"/></g><g transform="translate(-639.5 132.7)"><path fill="#1E3FC4" d="M859.76 116.31 L1243.17 116.31 Q1259.93 116.31 1251.55 130.82 L1207.83 206.55 Q1199.45 221.06 1182.69 221.06 L920.24 221.06 Q903.48 221.06 895.1 206.55 L851.38 130.82 Q843 116.31 859.76 116.31 Z"/><path fill="#fff" transform="translate(934.91 192.78) scale(0.26 -0.26) translate(-20 -34)" d="M20 34 L74 34 L128 127.53 L182 34 L213 34 L143.5 154.38 L148.5 163.04 L223 34 L236 34 L128 221.06 Z M92.08 48 L163.92 48 L144.29 82 L111.71 82 Z"/><g transform="translate(993.99 144.59) scale(0.26) translate(0 -34)"><path fill="#fff" d="M191.06 127.53 A95.53 95.53 0 1 1 159.45 56.54 L128.67 90.72 A49.53 49.53 0 1 0 145.06 127.53 Z M105.44 127.53 L191.06 127.53 A95.53 95.53 0 0 1 186.99 155.13 L105.44 155.13 Z"/><path fill="#1E3FC4" d="M160.57 178.34 A82.53 82.53 0 0 1 112.69 208.26 L110.89 199.79 A73.87 73.87 0 0 0 153.74 173.01 Z"/></g><path fill="#fff" d="M1049.48 144.59 L1079.35 144.59 L1079.35 157.6 L1062.49 157.6 L1062.49 163.22 L1076.36 163.22 L1076.36 174.15 L1062.49 174.15 L1062.49 179.77 L1079.35 179.77 L1079.35 192.78 L1049.48 192.78 Z"/><path fill="#fff" d="M1085.62 144.59 L1100.64 144.59 L1127.07 192.78 L1112.05 192.78 Z"/><path fill="#fff" d="M1085.62 144.59 L1098.63 144.59 L1098.63 192.78 L1085.62 192.78 Z"/><path fill="#fff" d="M1114.06 144.59 L1127.07 144.59 L1127.07 192.78 L1114.06 192.78 Z"/><path fill="#fff" d="M1133.33 144.59 L1168.03 144.59 L1168.03 157.6 L1157.19 157.6 L1157.19 192.78 L1144.17 192.78 L1144.17 157.6 L1133.33 157.6 Z"/></g></svg>', WHALE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M23.748 4.482c-.254-.124-.364.113-.512.234-.051.039-.094.09-.137.136-.372.397-.806.657-1.373.626-.829-.046-1.537.214-2.163.848-.133-.782-.575-1.248-1.247-1.548-.352-.156-.708-.311-.955-.65-.172-.241-.219-.51-.305-.774-.055-.16-.11-.323-.293-.35-.2-.031-.278.136-.356.276-.313.572-.434 1.202-.422 1.84.027 1.436.633 2.58 1.838 3.393.137.093.172.187.129.323-.082.28-.18.552-.266.833-.055.179-.137.217-.329.14a5.526 5.526 0 01-1.736-1.18c-.857-.828-1.631-1.742-2.597-2.458a11.365 11.365 0 00-.689-.471c-.985-.957.13-1.743.388-1.836.27-.098.093-.432-.779-.428-.872.004-1.67.295-2.687.684a3.055 3.055 0 01-.465.137 9.597 9.597 0 00-2.883-.102c-1.885.21-3.39 1.102-4.497 2.623C.082 8.606-.231 10.684.152 12.85c.403 2.284 1.569 4.175 3.36 5.653 1.858 1.533 3.997 2.284 6.438 2.14 1.482-.085 3.133-.284 4.994-1.86.47.234.962.327 1.78.397.63.059 1.236-.03 1.705-.128.735-.156.684-.837.419-.961-2.155-1.004-1.682-.595-2.113-.926 1.096-1.296 2.746-2.642 3.392-7.003.05-.347.007-.565 0-.845-.004-.17.035-.237.23-.256a4.173 4.173 0 001.545-.475c1.396-.763 1.96-2.015 2.093-3.517.02-.23-.004-.467-.247-.588zM11.581 18c-2.089-1.642-3.102-2.183-3.52-2.16-.392.024-.321.471-.235.763.09.288.207.486.371.739.114.167.192.416-.113.603-.673.416-1.842-.14-1.897-.167-1.361-.802-2.5-1.86-3.301-3.307-.774-1.393-1.224-2.887-1.298-4.482-.02-.386.093-.522.477-.592a4.696 4.696 0 011.529-.039c2.132.312 3.946 1.265 5.468 2.774.868.86 1.525 1.887 2.202 2.891.72 1.066 1.494 2.082 2.48 2.914.348.292.625.514.891.677-.802.09-2.14.11-3.054-.614zm1-6.44a.306.306 0 01.415-.287.302.302 0 01.2.288.306.306 0 01-.31.307.303.303 0 01-.304-.308zm3.11 1.596c-.2.081-.399.151-.59.16a1.245 1.245 0 01-.798-.254c-.274-.23-.47-.358-.552-.758a1.73 1.73 0 01.016-.588c.07-.327-.008-.537-.239-.727-.187-.156-.426-.199-.688-.199a.559.559 0 01-.254-.078c-.11-.054-.2-.19-.114-.358.028-.054.16-.186.192-.21.356-.202.767-.136 1.146.016.352.144.618.408 1.001.782.391.451.462.576.685.914.176.265.336.537.445.848.067.195-.019.354-.25.452z"/></svg>', ENDORSEMENT = "Built on DeepSeek Harness", BRAND_INNER = '<img class="vora-stage-portrait" src="'.concat(STAGE_PORTRAIT_URL, '" alt="" draggable="false"><div class="vora-stage-lockup" role="img" aria-label="Vora Agent, ').concat(ENDORSEMENT, '"><span class="vora-stage-wordmark">').concat(WORDMARK_SVG, '</span><span class="vora-stage-endorsement">').concat(WHALE_SVG).concat(ENDORSEMENT, "</span></div>"), BOOT_TITLE = "\u6B63\u5728\u8FDE\u63A5 Vora Agent", BOOT_MIN_MS = 800, STAGE_CSS = "\n.vora-stage{position:fixed;inset:0;z-index:__GATE_LAYER__;display:grid;place-items:center;overflow:auto;padding:48px 24px;background:var(--vora-canvas,var(--dsw-alias-bg-base));color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;line-height:1.5}\n.vora-stage[data-entering]{animation:vora-stage-in var(--vora-panel-in,240ms ease-out)}\n.vora-stage[data-closing]{animation:vora-stage-out 240ms ease-in forwards;pointer-events:none}\n.vora-stage-column{display:flex;flex-direction:column;align-items:center;gap:32px;width:min(360px,100%)}\n/* The portrait takes what the window's height leaves after the lockup, panel and foot, between 180 and 400px, so a\n   short window shrinks the art instead of scrolling the panel away. It dissolves downward into the page; the lockup sits\n   on the dissolve, past the point where the white shirt would still fight VORA's white ink in the dark theme. */\n.vora-stage-brand{--stage-portrait-h:clamp(180px,calc((100dvh - 600px) / .7),400px);display:flex;flex-direction:column;align-items:center;width:100%;margin-bottom:-8px}\n.vora-stage-portrait{display:block;flex:none;width:auto;height:var(--stage-portrait-h);aspect-ratio:700/720;-webkit-mask-image:linear-gradient(#000 34%,transparent 78%);mask-image:linear-gradient(#000 34%,transparent 78%);user-select:none;pointer-events:none}\n.vora-stage-lockup{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;margin-top:calc(var(--stage-portrait-h) * -.3)}\n.vora-stage-wordmark{display:block;color:var(--vora-ink,var(--dsw-alias-label-primary))}\n.vora-stage-wordmark>svg{display:block;width:176px;height:auto}\n/* A glass band with no edge of its own: it thins out over the outer quarter at each end, so it reads as a light\n   pressed into the page rather than a chip (Cindy's script line over the art). */\n.vora-stage-endorsement{display:flex;align-items:center;gap:6px;padding:5px 30px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:11px;font-weight:500;line-height:14px;letter-spacing:.02em;white-space:nowrap;background:color-mix(in srgb,var(--vora-ink,var(--dsw-alias-label-primary)) 7%,transparent);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);-webkit-mask-image:linear-gradient(90deg,transparent,#000 24%,#000 76%,transparent);mask-image:linear-gradient(90deg,transparent,#000 24%,#000 76%,transparent)}\n.vora-stage-endorsement>svg{display:block;flex:none;width:14px;height:14px}\n.vora-stage-panel{display:grid;box-sizing:border-box;width:100%;height:312px;padding:28px;border:1px solid var(--vora-line,var(--dsw-alias-border-l2));border-radius:20px;background:var(--vora-surface,var(--dsw-alias-bg-layer-1))}\n/* Under the panel: the other ways in and the consent row. Its height is kept on every view, the first frame's too, so\n   the column never moves; only the sign-in views fill it. */\n.vora-stage-foot{display:flex;flex-direction:column;align-items:center;gap:14px;box-sizing:border-box;width:100%;height:72px;margin-top:-12px}\n.vora-stage-foot[data-hidden]{visibility:hidden}\n.vora-stage-view{grid-area:1/1;display:flex;flex-direction:column;align-items:center;min-width:0;text-align:center}\n.vora-stage-view[data-entering]{animation:vora-view-in 420ms cubic-bezier(.35,.1,.25,1) both}\n.vora-stage-view[data-leaving]{animation:vora-view-out 150ms ease-in forwards;pointer-events:none}\n.vora-stage-title{margin:0;font-size:16px;font-weight:600;line-height:1.4}\n.vora-stage-sub{margin:4px 0 0;color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-stage-sub[role=\"alert\"]{color:var(--vora-error,var(--dsw-alias-state-error-primary))}\n.vora-stage-spinner{display:block;box-sizing:border-box;width:28px;height:28px;margin:auto;border:2px solid var(--vora-line,var(--dsw-alias-border-l2));border-top-color:var(--vora-muted,var(--dsw-alias-label-secondary));border-radius:50%;animation:vora-spin .9s linear infinite}\n.vora-stage-stalled{position:absolute;bottom:32px;left:0;right:0;margin:0;color:var(--vora-muted,var(--dsw-alias-label-secondary));text-align:center;opacity:0;animation:vora-stage-in 0s linear 12s forwards}\n@keyframes vora-stage-in{from{opacity:0}}\n@keyframes vora-stage-out{to{opacity:0}}\n@keyframes vora-view-in{from{opacity:0;transform:translateY(20px)}}\n@keyframes vora-view-out{to{opacity:0}}\n@keyframes vora-spin{to{transform:rotate(360deg)}}\n@media (prefers-reduced-motion:reduce){.vora-stage-view[data-entering]{animation-name:vora-stage-in}.vora-stage-spinner{animation-duration:2.4s}}\n", BOOT_HTML = '<div class="vora-stage-column"><div class="vora-stage-brand">'.concat(BRAND_INNER, '</div><div class="vora-stage-panel"><div class="vora-stage-view"><p class="vora-stage-title">').concat(BOOT_TITLE, '</p><span class="vora-stage-spinner"></span></div></div><div class="vora-stage-foot" data-hidden></div></div>');

// packages/dsh-vora/dsh/styles.js
var STYLES = '\n.vora-stage-actions{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%;margin-top:auto}\n.vora-stage-or{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;width:100%;color:var(--vora-faint,var(--dsw-alias-label-tertiary));font-size:12px;line-height:1}\n.vora-stage-or i{height:1px;background:var(--vora-line,var(--dsw-alias-border-l2))}\n/* The consent page\'s line (vora-frontend .agent-link): this computer \u2014 the browser, a light running along it while waiting. */\n.vora-stage-wire{display:grid;grid-template-columns:auto 1fr auto;align-items:center;column-gap:6px;width:100%;box-sizing:border-box;margin:auto 0;padding:0 24px}\n.vora-stage-wire-end{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;corner-shape:round;background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));box-shadow:0 0 0 1px var(--vora-line,var(--dsw-alias-border-l2));color:var(--vora-ink,var(--dsw-alias-label-primary))}\n/* The light is a brighter stretch of the line itself (U-088): as thick as the line, no glow, clipped to the line between\n   the two ends, so no frame reaches or covers either icon. It crosses at an even pace, then rests before the next pass. */\n.vora-stage-wire-line{position:relative;height:1px;overflow:hidden;background:var(--vora-line,var(--dsw-alias-border-l2))}\n.vora-stage-wire-line i{position:absolute;inset:0;background:linear-gradient(90deg,transparent,var(--vora-metal-tint,currentColor),transparent) no-repeat;background-size:40% 100%;background-position:-66.667% 0;animation:vora-wire-flow 2.4s linear infinite}\n/* With a 40% wide image, -66.667% puts it just left of the line and 166.667% just right of it. */\n@keyframes vora-wire-flow{0%{background-position:-66.667% 0}70%,100%{background-position:166.667% 0}}\n@media (prefers-reduced-motion:reduce){.vora-stage-wire-line i{background-position:50% 0;animation:none}}\n/* The one text field of a sign-in view (DESIGN.md \xA76.8): surface, 10px, a 1px line-strong edge that only turns muted\n   on focus and error on a refusal; the error is a bubble out of the top-right corner, never a line under the field. */\n.vora-field{position:relative;width:100%}\n.vora-field-input{box-sizing:border-box;width:100%;height:40px;padding:0 14px;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l3));border-radius:var(--vora-radius-input,10px);background:var(--vora-surface,var(--dsw-alias-bg-layer-1));color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:14px;outline:none;transition:border-color var(--vora-duration-feedback,150ms)}\n.vora-field-input::placeholder{color:var(--vora-faint,var(--dsw-alias-label-tertiary))}\n.vora-field-input:focus{border-color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-field-input[aria-invalid="true"]{border-color:var(--vora-error,var(--dsw-alias-state-error-primary))}\n.vora-field-input[data-code]{font-variant-numeric:tabular-nums;letter-spacing:.3em;text-align:center}\n.vora-field-input[data-code]::placeholder{letter-spacing:normal}\n.vora-field-bubble{position:absolute;right:0;bottom:calc(100% + 8px);z-index:1;max-width:100%;padding:6px 10px;border-radius:8px;background:var(--vora-error-soft,var(--dsw-alias-bg-layer-2));color:var(--vora-error,var(--dsw-alias-state-error-primary));font-size:12px;font-weight:500;line-height:1.4;text-align:left;transform-origin:calc(100% - 16px) 100%;animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}\n.vora-field-bubble::after{content:"";position:absolute;top:100%;right:12px;border:4px solid transparent;border-top-color:var(--vora-error-soft,var(--dsw-alias-bg-layer-2))}\n/* Under the code step\'s button: change the address, send again. */\n.vora-stage-links{display:flex;justify-content:space-between;align-items:center;width:100%;height:20px;font-size:12px}\n.vora-stage-link{padding:0;border:0;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;cursor:pointer;text-decoration:underline;text-decoration-color:transparent;text-underline-offset:2px;transition:text-decoration-color var(--vora-duration-feedback,150ms)}\n.vora-stage-link:hover{text-decoration-color:currentColor}\n.vora-stage-link[aria-busy]{color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:default}\n.vora-stage-links[data-single]{justify-content:center}\n.vora-stage-link[data-quiet]{color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-stage-link[data-quiet]:hover{color:var(--vora-ink,var(--dsw-alias-label-primary))}\n/* A guest asked to sign in can close the stage: the top-right corner, as a full-window sheet\'s close. */\n.vora-stage-dismiss{position:fixed;top:16px;right:16px;display:grid;place-items:center;width:32px;height:32px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms),color var(--vora-duration-feedback,150ms)}\n.vora-stage-dismiss:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));color:var(--vora-ink,var(--dsw-alias-label-primary))}\n.vora-stage-hint{color:var(--vora-muted,var(--dsw-alias-label-secondary));font-variant-numeric:tabular-nums}\n/* The other ways in: round buttons of one size in one row (U-027, U-052), each named by its tooltip (U-029). */\n.vora-gate-secondary{position:relative;display:grid;place-items:center;width:100%;height:40px;padding:0 24px;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l3));border-radius:999px;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:14px;font-weight:500;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms),transform var(--vora-motion-press,160ms ease-out)}\n.vora-gate-secondary:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n.vora-gate-secondary:active:not([aria-disabled]){transform:scale(.97)}\n.vora-gate-secondary[aria-busy] .vora-gate-primary-label{color:transparent}\n.vora-gate-secondary[aria-busy]::after{content:"";position:absolute;width:14px;height:14px;border:1.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:vora-spin .8s linear infinite}\n.vora-gate-primary{position:relative;display:grid;place-items:center;width:100%;height:40px;padding:0 24px;border:0;border-radius:999px;background:var(--vora-primary,var(--dsw-alias-button-primary-fill));color:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted));font:inherit;font-size:14px;font-weight:500;cursor:pointer;transition:transform var(--vora-motion-press,160ms ease-out)}\n.vora-gate-primary:active:not([aria-disabled]){transform:scale(.97)}\n.vora-gate-primary[aria-disabled]{cursor:default}\n.vora-gate-primary[aria-busy] .vora-gate-primary-label{color:transparent}\n.vora-gate-primary[aria-busy]::after{content:"";position:absolute;width:14px;height:14px;border:1.5px solid currentColor;border-right-color:transparent;border-radius:50%;animation:vora-spin .8s linear infinite}\n/* The consent row under the button, as on Cindy\'s and Vora\'s own sign-in. Signing in without it raises a field-level\n   bubble under the checkbox (U-108), not a line of red text; above it would cover the button of the same ink. */\n.vora-stage-consent{position:relative;display:flex;align-items:center;gap:6px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px;white-space:nowrap}\n.vora-stage-consent label{cursor:pointer}\n.vora-stage-consent a{color:var(--vora-ink,var(--dsw-alias-label-primary));text-decoration:underline;text-underline-offset:2px}\n.vora-stage-check{display:grid;flex:none;place-items:center;width:14px;height:14px;padding:0;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l3));border-radius:50%;background:transparent;color:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted));cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms),border-color var(--vora-duration-feedback,150ms)}\n.vora-stage-check[data-state="checked"]{border-color:var(--vora-primary,var(--dsw-alias-button-primary-fill));background:var(--vora-primary,var(--dsw-alias-button-primary-fill))}\n.vora-stage-check-mark{display:grid;place-items:center}\n.vora-stage-bubble{position:absolute;top:calc(100% + 10px);left:-10px;padding:6px 10px;border-radius:8px;background:var(--vora-ink,var(--dsw-alias-label-primary));color:var(--vora-canvas,var(--dsw-alias-bg-base));font-size:12px;font-weight:500;line-height:1.4;transform-origin:17px 0;animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}\n.vora-stage-bubble::after{content:"";position:absolute;bottom:100%;left:13px;border:4px solid transparent;border-bottom-color:var(--vora-ink,var(--dsw-alias-label-primary))}\n.vora-stage :focus,.vora-stage :focus-visible,.vora-account-trigger:focus,.vora-account-credits:focus,.vora-credits-panel:focus,.vora-account-menu :focus{outline:none}\n/* The account seat at the foot of the sidebar (DESIGN.md \xA77.1): a 54px glass pill (U-061) on the sidebar. The avatar\n   spans both rows; the name above the full email; the credit iris at the far end, a 32px circle spanning both rows.\n   The menu trigger lies under the whole pill, so hovering anywhere but the iris deepens the pill one step without\n   losing the glass. The rail keeps the avatar alone, a 36px circle like its other buttons. */\n.vora-account{--account-fill:var(--vora-glass-thin,var(--dsw-alias-bg-layer-1));position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-rows:auto auto;align-content:center;align-items:center;column-gap:10px;row-gap:1px;box-sizing:border-box;width:100%;min-width:0;height:40px;padding:0 6px;border-radius:999px;background:var(--account-fill);box-shadow:inset 0 0 0 1px var(--vora-edge-float,var(--dsw-alias-border-l1));-webkit-backdrop-filter:var(--vora-glass-thin-filter,none);backdrop-filter:var(--vora-glass-thin-filter,none);color:var(--vora-ink,var(--dsw-alias-label-primary));transition:background-color var(--vora-duration-feedback,150ms)}\n.vora-account:has(> .vora-account-trigger:hover),.vora-account[data-open]{background:linear-gradient(color-mix(in srgb,currentColor 7%,transparent),color-mix(in srgb,currentColor 7%,transparent)),var(--account-fill)}\n.vora-account>:not(.vora-account-trigger){position:relative;pointer-events:none}\n.vora-account-seat{position:relative;width:100%;min-width:0}\n.vora-account-above{position:absolute;left:0;right:0;bottom:calc(100% + 8px);z-index:2}\n.vora-account-above:empty{display:none}\n.vora-account>.vora-account-trigger{position:absolute;inset:0;width:auto;height:auto;padding:0;border:0;border-radius:inherit;background:transparent;cursor:pointer}\n.vora-account-trigger{box-sizing:border-box;display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}\n.vora-account-trigger:not([data-wide]):is(:hover,[data-state="open"]){background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n.vora-settings-account{display:flex;align-items:center;gap:12px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}\n.vora-settings-account>.vora-account-avatar{width:40px;height:40px;font-size:16px}\n.vora-settings-account-text{flex:1;min-width:0}\n.vora-settings-account-name{overflow:hidden;font-size:14px;line-height:20px;text-overflow:ellipsis;white-space:nowrap}\n.vora-settings-account-detail{margin-top:4px;overflow:hidden;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}\n.vora-account-avatar{position:relative;display:grid;flex:none;place-items:center;box-sizing:border-box;width:32px;height:32px;overflow:hidden;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:50%;corner-shape:round;background:var(--vora-glass-thin,var(--dsw-alias-bg-layer-1));color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:14px;font-weight:500}\n.vora-account-avatar[data-picture]{border:0}\n.vora-account-avatar[data-waiting]{border:0;background:color-mix(in srgb,currentColor 12%,transparent);animation:vora-avatar-wait 1.1s ease-in-out infinite alternate}\n.vora-account-picture{width:100%;height:100%;object-fit:cover;user-select:none;-webkit-user-drag:none;animation:vora-fade-in 200ms ease-out}\n.vora-account>.vora-account-avatar{grid-row:1/3;width:28px;height:28px;font-size:13px}\n@keyframes vora-avatar-wait{from{opacity:.55}to{opacity:1}}\n.vora-account-name{grid-column:2;grid-row:1;overflow:hidden;font-size:14px;font-weight:600;line-height:18px;text-overflow:ellipsis;white-space:nowrap}\n.vora-account-sub{grid-column:2;grid-row:2;overflow:hidden;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:10px;line-height:13px;text-overflow:ellipsis;white-space:nowrap}\n.vora-account>.vora-account-credits{pointer-events:auto}\n.vora-account-credits{grid-column:3;grid-row:1/3;display:grid;place-items:center;box-sizing:border-box;width:28px;height:28px;min-height:28px;padding:0;border:0;border-radius:50%;corner-shape:round;background:transparent;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}\n.vora-account-credits:is(:hover,[data-state="open"]){background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n/* The balance opens as the menus\' glass panel; rows are label left, amount right, one size (U-106). */\n.vora-credits-panel{position:relative;z-index:70;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:200px;padding:6px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-card,16px);background:var(--vora-glass-panel,var(--dsw-alias-bg-layer-3));-webkit-backdrop-filter:var(--vora-glass-panel-filter,none);backdrop-filter:var(--vora-glass-panel-filter,none);box-shadow:var(--vora-glass-shadow,none);color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;transform-origin:var(--radix-popover-content-transform-origin);animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}\n.vora-credits-panel[data-state="closed"]{animation:vora-pop-out var(--vora-pop-out,130ms ease-in) forwards;pointer-events:none}\n.vora-credits-row{display:flex;align-items:center;justify-content:space-between;gap:16px;height:34px;padding:0 10px}\n.vora-credits-label{color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-credits-value{display:inline-flex;align-items:center;gap:6px;font-weight:500;font-variant-numeric:tabular-nums}\n.vora-credits-value[data-unknown]{color:var(--vora-muted,var(--dsw-alias-label-secondary));font-weight:400}\n.vora-credit-iris{flex:none}\n.vora-credit-iris-rim{stroke:rgb(0 0 0 / 35%)}\n/* Its menu is every menu\'s glass panel with the one gliding hover (U-044, U-103), the same as the sidebar\'s \u66F4\u591A. */\n.vora-account-menu{--pc-instant:180ms;--pc-ease-out:cubic-bezier(.16,1,.3,1);--pc-ease-in:cubic-bezier(.4,0,1,1);position:relative;z-index:70;box-sizing:border-box;display:flex;flex-direction:column;gap:4px;min-width:200px;padding:6px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-card,16px);background:var(--vora-glass-panel,var(--dsw-alias-bg-layer-3));-webkit-backdrop-filter:var(--vora-glass-panel-filter,none);backdrop-filter:var(--vora-glass-panel-filter,none);box-shadow:var(--vora-glass-shadow,none);color:var(--vora-ink,var(--dsw-alias-label-primary));font-size:13px;transform-origin:var(--radix-dropdown-menu-content-transform-origin);animation:vora-pop-in var(--vora-pop-in,200ms ease-out)}\n.vora-account-menu[data-state="closed"]{animation:vora-pop-out var(--vora-pop-out,130ms ease-in) forwards;pointer-events:none}\n.vora-account-glide{position:absolute;left:0;top:0;z-index:0;border-radius:var(--vora-radius-input,10px);background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));opacity:0;pointer-events:none}\n.vora-account-item{position:relative;z-index:1;box-sizing:border-box;display:flex;align-items:center;gap:8px;height:34px;padding:0 10px;border-radius:var(--vora-radius-input,10px);white-space:nowrap;cursor:pointer;outline:none}\n.vora-account-item svg{flex:none;color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-account-item-label{flex:1;min-width:0}\n.vora-account-item[data-disabled]{color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:default}\n/* Under the new-conversation composer (hero-start.js): the block hangs below the input bar out of flow, so the card\n   keeps the hero\'s centre (KB-263). Its left edge is the card\'s: the bar pads its sides by the composer clearance. */\n[data-composer-seat] :has(>.vora-hero-start){position:relative}\n.vora-hero-start{position:absolute;top:calc(100% + 10px);left:var(--dsh-composer-side-clearance,0px);right:var(--dsh-composer-side-clearance,0px);display:flex;flex-direction:column;gap:10px;animation:vora-fade-in var(--vora-panel-in,240ms ease-out)}\n.vora-hero-ways{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-left:4px}\n.vora-hero-ways-lead{color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px}\n.vora-hero-way{display:inline-flex;align-items:center;gap:6px;height:32px;min-height:32px;padding:0 12px 0 10px;border:1px solid var(--vora-edge-float,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-full,9999px);background:var(--vora-glass-thin,var(--dsw-alias-bg-layer-1));backdrop-filter:var(--vora-glass-thin-filter,none);color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:13px;white-space:nowrap;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}\n.vora-hero-way:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n.vora-hero-way svg{flex:none;color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-hero-way[aria-busy]{color:var(--vora-muted,var(--dsw-alias-label-secondary));cursor:progress}\n.vora-hero-suggestions{display:flex;flex-direction:column;align-items:flex-start}\n.vora-hero-tasks{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px}\n.vora-hero-glide{position:absolute;left:0;top:0;z-index:0;border-radius:var(--vora-radius-full,9999px);background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));opacity:0;pointer-events:none}\n.vora-hero-task{position:relative;z-index:1;display:inline-flex;align-items:center;gap:10px;max-width:100%;height:36px;min-height:36px;padding:0 12px;border:0;border-radius:var(--vora-radius-full,9999px);background:transparent;color:var(--vora-muted,var(--dsw-alias-label-secondary));font:inherit;font-size:14px;cursor:pointer;transition:color var(--vora-duration-feedback,150ms)}\n.vora-hero-task[data-menu-active]{color:var(--vora-ink,var(--dsw-alias-label-primary))}\n.vora-hero-task svg{flex:none}\n.vora-hero-task-label{overflow:hidden;min-width:0;text-overflow:ellipsis;white-space:nowrap}\n.vora-hero-foot{display:flex;gap:4px;padding-left:4px;opacity:0;transition:opacity var(--vora-duration-feedback,150ms)}\n.vora-hero-suggestions:hover .vora-hero-foot{opacity:1}\n.vora-hero-foot-action{display:inline-flex;align-items:center;gap:4px;height:24px;min-height:24px;padding:0 8px;border:0;border-radius:var(--vora-radius-full,9999px);background:transparent;color:var(--vora-faint,var(--dsw-alias-label-tertiary));font:inherit;font-size:12px;cursor:pointer}\n.vora-hero-foot-action:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover));color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-hero-start :focus,.vora-hero-start :focus-visible{outline:none}\n/* Settings \u2192 Models, after the providers list (model-sources.js): one list of the sources that need no API key. */\n.vora-sources{display:flex;flex-direction:column;gap:8px;margin-top:24px}\n.vora-sources-title{margin:0;color:var(--vora-faint,var(--dsw-alias-label-tertiary));font-size:12px;font-weight:500}\n.vora-sources-list{display:flex;flex-direction:column;border:1px solid var(--vora-line,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-card,16px);overflow:hidden}\n.vora-source+.vora-source{border-top:1px solid var(--vora-line,var(--dsw-alias-border-l1))}\n.vora-source-row{display:flex;align-items:center;gap:12px;padding:10px 14px 10px 10px}\n.vora-source-toggle{display:flex;flex:1;align-items:center;gap:12px;min-width:0;padding:4px;border:0;border-radius:var(--vora-radius-input,10px);background:transparent;color:inherit;font:inherit;text-align:left}\nbutton.vora-source-toggle{cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}\nbutton.vora-source-toggle:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n.vora-source-mark{display:grid;flex:none;place-items:center;width:32px;height:32px;border-radius:var(--vora-radius-sm,8px);background:var(--vora-control,var(--dsw-alias-bg-layer-2));color:var(--vora-ink,var(--dsw-alias-label-primary))}\n.vora-source-glyph{font-size:14px;font-weight:700}\n/* An account picture is the whole mark: a round photo (U-139), not a picture inside the square tile. */\n.vora-source-mark:has(>.vora-account-avatar){background:none}\n.vora-source-mark>.vora-account-avatar{width:100%;height:100%}\n.vora-source-name{display:flex;flex:1;flex-direction:column;min-width:0}\n.vora-source-title{font-size:14px;font-weight:500}\n.vora-source-sub{overflow:hidden;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px;text-overflow:ellipsis;white-space:nowrap}\n.vora-source-status{display:inline-flex;flex:none;align-items:center;gap:6px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-size:12px;white-space:nowrap}\n.vora-source-status i{width:7px;height:7px;border-radius:50%;background:var(--vora-faint,var(--dsw-alias-label-tertiary))}\n.vora-source-status[data-tone="ok"] i{background:var(--vora-success,var(--dsw-alias-state-success-primary))}\n.vora-source-status[data-tone="warn"] i{background:var(--vora-warning,var(--dsw-alias-state-warning-primary))}\n.vora-source-chevron{display:grid;flex:none;color:var(--vora-faint,var(--dsw-alias-label-tertiary));transition:transform var(--vora-duration-feedback,150ms)}\n.vora-source[data-open] .vora-source-chevron{transform:rotate(180deg)}\n.vora-source-action{flex:none;height:30px;min-height:30px;padding:0 12px;border:1px solid var(--vora-line,var(--dsw-alias-border-l1));border-radius:var(--vora-radius-button,12px);background:var(--vora-control,var(--dsw-alias-bg-layer-2));color:var(--vora-ink,var(--dsw-alias-label-primary));font:inherit;font-size:13px;white-space:nowrap;cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}\n.vora-source-action:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n.vora-source-action[data-variant="primary"]{border-color:transparent;background:var(--vora-primary,var(--dsw-alias-button-primary-fill));color:var(--vora-on-primary,var(--dsw-alias-label-primary-inverted))}\n.vora-source-action[data-variant="primary"]:hover{background:var(--vora-primary-hover,var(--dsw-alias-button-primary-fill-hover))}\n.vora-source-action[aria-disabled]{opacity:.45;cursor:default}\n.vora-source-action[aria-busy]{cursor:progress}\n.vora-source-details{display:flex;flex-direction:column;gap:8px;padding:0 18px 14px 62px;font-size:12px}\n.vora-source-fact{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px}\n.vora-source-fact-label{color:var(--vora-muted,var(--dsw-alias-label-secondary))}\n.vora-source-fact-dots{height:0;border-bottom:1px dotted var(--vora-line,var(--dsw-alias-border-l1))}\n.vora-source-fact-value{font-variant-numeric:tabular-nums}\n.vora-source-links{display:flex;gap:4px;margin-left:-8px}\n.vora-source-link{height:26px;min-height:26px;padding:0 8px;border:0;border-radius:var(--vora-radius-input,10px);background:transparent;color:var(--vora-accent-text,var(--dsw-alias-link));font:inherit;font-size:12px;cursor:pointer}\n.vora-source-link:hover{background:var(--vora-overlay,var(--dsw-alias-interactive-bg-hover))}\n.vora-source-meter{display:flex;flex-direction:column;gap:5px}\n.vora-source-meter-head{display:flex;justify-content:space-between;gap:12px;color:var(--vora-muted,var(--dsw-alias-label-secondary));font-variant-numeric:tabular-nums}\n.vora-source-meter-track{height:6px;border-radius:var(--vora-radius-full,9999px);background:var(--vora-accent-soft,var(--dsw-alias-bg-layer-2));overflow:hidden}\n.vora-source-meter-fill{display:block;height:100%;border-radius:inherit;background:var(--vora-accent,var(--dsw-alias-state-business-primary))}\n.vora-source-switch{display:flex;align-items:center;gap:12px;margin-top:2px}\n.vora-source-switch-text{display:flex;flex:1;flex-direction:column;min-width:0;font-size:13px}\n.vora-source-switch-note{color:var(--vora-faint,var(--dsw-alias-label-tertiary));font-size:12px}\n.vora-switch{position:relative;flex:none;width:32px;height:18px;min-height:18px;padding:0;border:1px solid var(--vora-line-strong,var(--dsw-alias-border-l2));border-radius:var(--vora-radius-full,9999px);background:var(--vora-control,var(--dsw-alias-bg-layer-2));cursor:pointer;transition:background-color var(--vora-duration-feedback,150ms)}\n.vora-switch[data-state="checked"]{border-color:transparent;background:var(--vora-accent,var(--dsw-alias-state-business-primary))}\n.vora-switch[aria-busy]{cursor:progress;opacity:.6}\n.vora-switch-thumb{position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:var(--vora-faint,var(--dsw-alias-label-tertiary));transition:transform var(--vora-duration-feedback,150ms)}\n.vora-switch[data-state="checked"] .vora-switch-thumb{transform:translateX(14px);background:var(--vora-on-accent,var(--dsw-alias-label-primary-inverted))}\n.vora-sources :focus,.vora-sources :focus-visible{outline:none}\n@keyframes vora-pop-in{from{opacity:0;transform:scale(.9)}}\n@keyframes vora-pop-out{to{opacity:0;transform:scale(.95)}}\n@media (prefers-reduced-motion:reduce){.vora-field-bubble,.vora-stage-bubble,.vora-account-menu,.vora-credits-panel{animation-name:vora-fade-in}:is(.vora-account-menu,.vora-credits-panel)[data-state="closed"]{animation-name:vora-fade-out}.vora-gate-primary{transition:none}.vora-account-avatar[data-waiting]{animation:none}}\n@keyframes vora-fade-in{from{opacity:0}}\n@keyframes vora-fade-out{to{opacity:0}}\n';

// packages/dsh-vora/dsh/client.source.js
var inject = ["slots", "connection"], LAUNCHER_PRIORITY = -1, LEGAL = { terms: "https://vora.rightkey.studio/legal/terms", privacy: "https://vora.rightkey.studio/legal/privacy" }, CONSENT_KEY = "dsh-vora.consent", consent = {
  read() {
    try {
      return localStorage.getItem(CONSENT_KEY) === "1";
    } catch {
      return !1;
    }
  },
  write(value) {
    try {
      value ? localStorage.setItem(CONSENT_KEY, "1") : localStorage.removeItem(CONSENT_KEY);
    } catch {
    }
  }
}, signedIn = (state) => state.session?.status === "signed-in", admitted = (state) => signedIn(state) || state.session?.guest === !0 && !state.prompting;
function useSession(store) {
  return (0, import_react12.useSyncExternalStore)(store.subscribe, store.getSnapshot);
}
function StageBrand() {
  return (0, import_react12.createElement)("div", { className: "vora-stage-brand", dangerouslySetInnerHTML: { __html: BRAND_INNER } });
}
function useKeepInside(ref, onEscape) {
  (0, import_react12.useEffect)(() => {
    let outside = (event) => !ref.current?.contains(event.target), holdFocus = (event) => {
      outside(event) && (event.stopImmediatePropagation(), ref.current?.querySelector("input, button")?.focus({ preventScroll: !0 }));
    }, holdKey = (event) => {
      onEscape && event.type === "keydown" && event.key === "Escape" && !event.isComposing ? (event.stopImmediatePropagation(), event.preventDefault(), onEscape()) : outside(event) ? (event.stopImmediatePropagation(), event.preventDefault()) : event.key === "Tab" && event.preventDefault();
    }, guards2 = [["focusin", holdFocus], ["keydown", holdKey], ["keyup", holdKey]];
    for (let [type, listener] of guards2) window.addEventListener(type, listener, !0);
    return () => {
      for (let [type, listener] of guards2) window.removeEventListener(type, listener, !0);
    };
  }, [ref, onEscape]);
}
function PrimaryButton({ label, busy, onClick, quiet = !1 }) {
  return (0, import_react12.createElement)("button", {
    type: "button",
    className: quiet ? "vora-gate-secondary" : "vora-gate-primary",
    "data-vora-glow": "",
    "aria-busy": busy || void 0,
    "aria-disabled": busy || void 0,
    onClick: () => {
      busy || onClick();
    }
  }, (0, import_react12.createElement)("span", { className: "vora-gate-primary-label" }, label));
}
function Consent({ agreed, onChange, nudged }) {
  return (0, import_react12.createElement)(
    "div",
    { className: "vora-stage-consent" },
    nudged && (0, import_react12.createElement)("span", { className: "vora-stage-bubble", role: "alert" }, "\u8BF7\u5148\u9605\u8BFB\u5E76\u540C\u610F\u7528\u6237\u534F\u8BAE\u548C\u9690\u79C1\u653F\u7B56"),
    (0, import_react12.createElement)(
      dist_exports.Root,
      { id: "vora-stage-consent", className: "vora-stage-check", checked: agreed, onCheckedChange: (value) => onChange(value === !0) },
      (0, import_react12.createElement)(dist_exports.Indicator, { className: "vora-stage-check-mark" }, (0, import_react12.createElement)(HugeiconsIcon, { icon: Tick02Icon, size: 10, strokeWidth: 2.5, absoluteStrokeWidth: !0, "aria-hidden": !0 }))
    ),
    (0, import_react12.createElement)(
      "label",
      { htmlFor: "vora-stage-consent" },
      "\u6211\u5DF2\u9605\u8BFB\u5E76\u540C\u610F ",
      (0, import_react12.createElement)("a", { href: LEGAL.terms, target: "_blank", rel: "noreferrer" }, "\u7528\u6237\u534F\u8BAE"),
      " \u548C ",
      (0, import_react12.createElement)("a", { href: LEGAL.privacy, target: "_blank", rel: "noreferrer" }, "\u9690\u79C1\u653F\u7B56")
    )
  );
}
function Field({ id, value, onChange, onEnter, error, ...rest }) {
  return (0, import_react12.createElement)(
    "div",
    { className: "vora-field" },
    (0, import_react12.createElement)("input", {
      id,
      className: "vora-field-input",
      value,
      spellCheck: !1,
      "aria-invalid": error ? "true" : void 0,
      "aria-describedby": error ? "".concat(id, "-error") : void 0,
      onChange: (event) => onChange(event.target.value),
      onKeyDown: (event) => {
        event.key === "Enter" && !event.nativeEvent.isComposing && (event.preventDefault(), onEnter());
      },
      ...rest
    }),
    error && (0, import_react12.createElement)("span", { id: "".concat(id, "-error"), className: "vora-field-bubble", role: "alert" }, error)
  );
}
var fieldError = (state, field) => state.error?.field === field ? state.error.message : null;
function Sub3({ state, children }) {
  let message = state.error && !state.error.field ? state.error.message : state.session?.failure?.message;
  return message ? (0, import_react12.createElement)("p", { className: "vora-stage-sub", role: "alert" }, message) : (0, import_react12.createElement)("p", { className: "vora-stage-sub" }, children);
}
var Title = ({ children }) => (0, import_react12.createElement)("h1", { id: "vora-stage-title", className: "vora-stage-title" }, children), methodsOf = (state) => state.session?.methods ?? { email: !0, providers: [] };
function SkipRow({ store, state }) {
  return state.prompting ? null : (0, import_react12.createElement)(
    "div",
    { className: "vora-stage-links", "data-single": "" },
    (0, import_react12.createElement)("button", { type: "button", className: "vora-stage-link", "data-quiet": "", "aria-busy": state.busy === "skip" || void 0, onClick: () => {
      state.busy || store.skip();
    } }, "\u6682\u4E0D\u767B\u5F55")
  );
}
function EmailView({ store, state, guard, draft }) {
  let [email, setEmail] = draft, methods = methodsOf(state), send = () => guard(() => store.sendCode(email.trim()));
  return methods.email ? (0, import_react12.createElement)(
    import_react12.Fragment,
    null,
    (0, import_react12.createElement)(Title, null, state.prompting ? "\u767B\u5F55 Vora \u8D26\u53F7" : "\u6B22\u8FCE\u4F7F\u7528 Vora Agent"),
    (0, import_react12.createElement)(Sub3, { state }, state.session?.provider === "mock" ? "\u6A21\u62DF\u767B\u5F55\uFF0C\u4E0D\u8FDE\u63A5 Vora \u670D\u52A1\u5668" : state.prompting ? "\u8FD9\u9879\u529F\u80FD\u9700\u8981 Vora \u8D26\u53F7" : "\u767B\u5F55 Vora \u8D26\u53F7\uFF0C\u4F7F\u7528 Vora \u7684\u5168\u90E8\u529F\u80FD"),
    (0, import_react12.createElement)(
      "div",
      { className: "vora-stage-actions" },
      (0, import_react12.createElement)(Field, {
        id: "vora-stage-email",
        type: "email",
        value: email,
        placeholder: "\u90AE\u7BB1",
        autoComplete: "email",
        autoFocus: !0,
        "aria-label": "\u90AE\u7BB1",
        error: fieldError(state, "email"),
        onChange: (value) => {
          setEmail(value), store.clearError();
        },
        onEnter: send
      }),
      (0, import_react12.createElement)(PrimaryButton, { label: "\u83B7\u53D6\u9A8C\u8BC1\u7801", busy: state.busy === "send-code", onClick: send }),
      // One way through the browser (2026-12-07): Google, GitHub and the rest are chosen on Vora's own sign-in page.
      (0, import_react12.createElement)("div", { className: "vora-stage-or", "aria-hidden": "true" }, (0, import_react12.createElement)("i"), "\u6216", (0, import_react12.createElement)("i")),
      (0, import_react12.createElement)(PrimaryButton, { label: "\u5728\u6D4F\u89C8\u5668\u4E2D\u767B\u5F55", quiet: !0, busy: state.busy === "browser", onClick: () => guard(() => store.signInWithBrowser()) }),
      (0, import_react12.createElement)(SkipRow, { store, state })
    )
  ) : (0, import_react12.createElement)(
    import_react12.Fragment,
    null,
    (0, import_react12.createElement)(Title, null, state.prompting ? "\u767B\u5F55 Vora \u8D26\u53F7" : "\u6B22\u8FCE\u4F7F\u7528 Vora Agent"),
    (0, import_react12.createElement)(Sub3, { state }, state.prompting ? "\u8FD9\u9879\u529F\u80FD\u9700\u8981 Vora \u8D26\u53F7" : "\u5728\u6D4F\u89C8\u5668\u91CC\u767B\u5F55 Vora \u8D26\u53F7"),
    (0, import_react12.createElement)(
      "div",
      { className: "vora-stage-actions" },
      (0, import_react12.createElement)(PrimaryButton, { label: "\u5728\u6D4F\u89C8\u5668\u4E2D\u767B\u5F55", busy: state.busy === "browser", onClick: () => guard(() => store.signInWithBrowser()) }),
      (0, import_react12.createElement)(SkipRow, { store, state })
    )
  );
}
var CODE_LENGTH = 6, COOLDOWN_SECONDS = 60;
function useCountdown(since) {
  let left = () => Math.max(0, COOLDOWN_SECONDS - Math.floor((Date.now() - since) / 1e3)), [seconds, setSeconds] = (0, import_react12.useState)(left);
  return (0, import_react12.useEffect)(() => {
    setSeconds(left());
    let timer = setInterval(() => {
      let value = left();
      setSeconds(value), value === 0 && clearInterval(timer);
    }, 1e3);
    return () => clearInterval(timer);
  }, [since]), seconds;
}
function CodeView({ store, state }) {
  let sent = state.sent ?? { email: "", at: 0 }, [code, setCode] = (0, import_react12.useState)(""), seconds = useCountdown(sent.at), submit = (value = code) => {
    value.trim() && store.signInWithCode(sent.email, value.trim());
  }, change = (value) => {
    let next = value.replace(/\s+/g, "").slice(0, CODE_LENGTH);
    setCode(next), store.clearError(), /^\d{6}$/.test(next) && state.busy !== "sign-in" && submit(next);
  };
  return (0, import_react12.createElement)(
    import_react12.Fragment,
    null,
    (0, import_react12.createElement)(Title, null, "\u8F93\u5165\u9A8C\u8BC1\u7801"),
    (0, import_react12.createElement)(Sub3, { state }, "\u5DF2\u53D1\u9001\u5230 ".concat(sent.email)),
    (0, import_react12.createElement)(
      "div",
      { className: "vora-stage-actions" },
      (0, import_react12.createElement)(Field, {
        id: "vora-stage-code",
        value: code,
        placeholder: "6 \u4F4D\u9A8C\u8BC1\u7801",
        inputMode: "numeric",
        autoComplete: "one-time-code",
        autoFocus: !0,
        maxLength: CODE_LENGTH,
        "aria-label": "\u9A8C\u8BC1\u7801",
        "data-code": "",
        error: fieldError(state, "code"),
        onChange: change,
        onEnter: () => submit()
      }),
      (0, import_react12.createElement)(PrimaryButton, { label: "\u767B\u5F55", busy: state.busy === "sign-in", onClick: () => submit() }),
      (0, import_react12.createElement)(
        "div",
        { className: "vora-stage-links" },
        (0, import_react12.createElement)("button", { type: "button", className: "vora-stage-link", onClick: store.changeEmail }, "\u66F4\u6362\u90AE\u7BB1"),
        seconds > 0 ? (0, import_react12.createElement)("span", { className: "vora-stage-hint" }, "".concat(seconds, " \u79D2\u540E\u53EF\u91CD\u65B0\u53D1\u9001")) : (0, import_react12.createElement)("button", { type: "button", className: "vora-stage-link", "aria-busy": state.busy === "send-code" || void 0, onClick: () => store.sendCode(sent.email) }, "\u91CD\u65B0\u53D1\u9001")
      )
    )
  );
}
function BrowserView({ store, state }) {
  return (0, import_react12.createElement)(
    import_react12.Fragment,
    null,
    (0, import_react12.createElement)(Title, null, "\u5728\u6D4F\u89C8\u5668\u4E2D\u5B8C\u6210\u767B\u5F55"),
    (0, import_react12.createElement)(Sub3, { state }, "\u5DF2\u5728\u6D4F\u89C8\u5668\u6253\u5F00 Vora\uFF0C\u70B9\u300C\u6388\u6743\u300D\u540E\u4F1A\u56DE\u5230\u8FD9\u91CC"),
    (0, import_react12.createElement)(
      "div",
      { className: "vora-stage-wire", role: "status", "aria-label": "\u7B49\u5F85\u6D4F\u89C8\u5668\u767B\u5F55" },
      (0, import_react12.createElement)("span", { className: "vora-stage-wire-end" }, (0, import_react12.createElement)(HugeiconsIcon, { icon: ComputerIcon, size: 18, strokeWidth: 1.5, "aria-hidden": !0 })),
      (0, import_react12.createElement)("span", { className: "vora-stage-wire-line", "aria-hidden": "true" }, (0, import_react12.createElement)("i")),
      (0, import_react12.createElement)("span", { className: "vora-stage-wire-end" }, (0, import_react12.createElement)(HugeiconsIcon, { icon: Globe02Icon, size: 18, strokeWidth: 1.5, "aria-hidden": !0 }))
    ),
    (0, import_react12.createElement)(
      "div",
      { className: "vora-stage-actions" },
      (0, import_react12.createElement)(PrimaryButton, { label: "\u91CD\u65B0\u6253\u5F00\u6D4F\u89C8\u5668", quiet: !0, busy: state.busy === "reopen", onClick: store.reopen }),
      (0, import_react12.createElement)("button", { type: "button", className: "vora-stage-link", "aria-busy": state.busy === "cancel" || void 0, onClick: store.cancel }, "\u53D6\u6D88")
    )
  );
}
var SIGN_IN_VIEWS = ["login", "code", "browser"], viewOf = (state, current) => state.session === null ? state.error ? "retry" : "boot" : admitted(state) ? SIGN_IN_VIEWS.includes(current) ? current : "boot" : state.session.waiting ? "browser" : state.sent ? "code" : "login";
function View({ name, store, state, guard, draft }) {
  return name === "login" ? (0, import_react12.createElement)(EmailView, { store, state, guard, draft }) : name === "code" ? (0, import_react12.createElement)(CodeView, { store, state }) : name === "browser" ? (0, import_react12.createElement)(BrowserView, { store, state }) : name === "retry" ? (0, import_react12.createElement)(
    import_react12.Fragment,
    null,
    (0, import_react12.createElement)(Title, null, "\u8FDE\u63A5\u5931\u8D25"),
    (0, import_react12.createElement)("p", { className: "vora-stage-sub", role: "alert" }, state.error?.message),
    (0, import_react12.createElement)("div", { className: "vora-stage-actions" }, (0, import_react12.createElement)(PrimaryButton, { label: "\u91CD\u8BD5", busy: !1, onClick: store.refresh }))
  ) : (0, import_react12.createElement)(
    import_react12.Fragment,
    null,
    (0, import_react12.createElement)(Title, null, BOOT_TITLE),
    (0, import_react12.createElement)("span", { className: "vora-stage-spinner", role: "status", "aria-label": BOOT_TITLE })
  );
}
function useViewSwap(state) {
  let [shown, setShown] = (0, import_react12.useState)({ current: viewOf(state, null), leaving: null, swapped: !1 }), view = viewOf(state, shown.current);
  return shown.current !== view && setShown({ current: view, leaving: shown.current, swapped: !0 }), { ...shown, settle: () => setShown((value) => ({ ...value, leaving: null })) };
}
function usePollWhileWaiting(store, waiting) {
  (0, import_react12.useEffect)(() => {
    if (!waiting) return;
    let timer = setInterval(store.refresh, 1500);
    return () => clearInterval(timer);
  }, [store, waiting]);
}
function Dismiss({ store }) {
  return (0, import_react12.createElement)(
    import_dsh_client_ui_primitives2.Tooltip,
    { label: "\u5173\u95ED", shortcutKeys: ["Esc"], side: "bottom", align: "end", delayMs: 150, portal: !1 },
    (0, import_react12.createElement)(
      "button",
      { type: "button", className: "vora-stage-dismiss", "aria-label": "\u5173\u95ED", onClick: store.dismissSignIn },
      (0, import_react12.createElement)(HugeiconsIcon, { icon: Cancel01Icon, size: 20, strokeWidth: 1.5, absoluteStrokeWidth: !0, "aria-hidden": !0 })
    )
  );
}
function Stage({ store, state, entering, closing, onClosed }) {
  let ref = (0, import_react12.useRef)(null), dismissible = state.prompting && !closing;
  useKeepInside(ref, dismissible ? store.dismissSignIn : null), usePollWhileWaiting(store, !!state.session?.waiting);
  let { current, leaving, swapped, settle } = useViewSwap(state), [agreed, setAgreed] = (0, import_react12.useState)(consent.read), [nudged, setNudged] = (0, import_react12.useState)(!1), draft = (0, import_react12.useState)(""), agree = (value) => {
    consent.write(value), setAgreed(value), value && setNudged(!1);
  }, guard = (run) => {
    agreed ? run() : setNudged(!0);
  }, view = (name, extra) => (0, import_react12.createElement)("div", { key: name, className: "vora-stage-view", ...extra }, (0, import_react12.createElement)(View, { name, store, state, guard, draft })), footShown = current === "login" || current === "code";
  return (0, import_react12.createElement)(
    "div",
    {
      ref,
      className: "vora-stage",
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "vora-stage-title",
      "data-entering": entering ? "" : void 0,
      "data-closing": closing ? "" : void 0,
      onAnimationEnd: (event) => {
        closing && event.target === ref.current && onClosed();
      }
    },
    (0, import_react12.createElement)(
      "div",
      { className: "vora-stage-column" },
      (0, import_react12.createElement)(StageBrand),
      (0, import_react12.createElement)(
        "div",
        { className: "vora-stage-panel" },
        leaving && view(leaving, { "data-leaving": "", "aria-hidden": "true", onAnimationEnd: (event) => {
          event.target === event.currentTarget && settle();
        } }),
        view(current, { "data-entering": swapped ? "" : void 0 })
      ),
      (0, import_react12.createElement)(
        "div",
        { className: "vora-stage-foot", "data-hidden": footShown ? void 0 : "", "aria-hidden": footShown ? void 0 : "true" },
        footShown && (0, import_react12.createElement)(Consent, { agreed, onChange: agree, nudged })
      )
    ),
    dismissible && (0, import_react12.createElement)(Dismiss, { store })
  );
}
function Gate({ store }) {
  let state = useSession(store), out = admitted(state), [phase, setPhase] = (0, import_react12.useState)("still"), prompted = (0, import_react12.useRef)(!1);
  return out || (prompted.current = state.prompting), (0, import_react12.useLayoutEffect)(() => (window[GATE_LIVE_FLAG] = !0, document.getElementById(GATE_BOOT_ID)?.remove(), () => {
    delete window[GATE_LIVE_FLAG];
  }), []), (0, import_react12.useLayoutEffect)(() => {
    if (phase !== "gone")
      return document.documentElement.setAttribute(GATE_OPEN_ATTRIBUTE, ""), () => document.documentElement.removeAttribute(GATE_OPEN_ATTRIBUTE);
  }, [phase === "gone"]), (0, import_react12.useEffect)(() => {
    if (!out) {
      setPhase((now) => now === "gone" ? "open" : now === "closing" ? "still" : now);
      return;
    }
    let timer = setTimeout(() => setPhase((now) => now === "gone" ? now : "closing"), Math.max(0, BOOT_MIN_MS - performance.now()));
    return () => clearTimeout(timer);
  }, [out]), phase === "gone" ? null : (0, import_react_dom3.createPortal)((0, import_react12.createElement)(Stage, { store, state: out ? { ...state, prompting: prompted.current } : state, entering: phase === "open", closing: phase === "closing", onClosed: () => setPhase("gone") }), document.body);
}
var icon3 = (glyph, size4) => (0, import_react12.createElement)(HugeiconsIcon, { icon: glyph, size: size4, strokeWidth: 1.5, absoluteStrokeWidth: !0, "aria-hidden": !0 });
function useGlide2() {
  let detach = (0, import_react12.useRef)(null);
  return (0, import_react12.useCallback)((node) => {
    detach.current?.(), detach.current = node ? attachMenuHighlight(node, node.querySelector(":scope > .vora-account-glide")) : null;
  }, []);
}
function CreditsButton({ credits, pill }) {
  let [open, setOpen] = (0, import_react12.useState)(!1), known = Number.isFinite(credits);
  return (0, import_react12.createElement)(
    dist_exports7.Root,
    { open, onOpenChange: setOpen },
    (0, import_react12.createElement)(dist_exports7.Anchor, { virtualRef: pill }),
    (0, import_react12.createElement)(
      import_dsh_client_ui_primitives2.Tooltip,
      { label: "\u79EF\u5206", delayMs: 500, side: "top", portal: !0, disabled: open },
      (0, import_react12.createElement)(dist_exports7.Trigger, { className: "vora-account-credits", "aria-label": "\u79EF\u5206" }, (0, import_react12.createElement)(CreditIris, { size: 16 }))
    ),
    (0, import_react12.createElement)(
      dist_exports7.Portal,
      null,
      (0, import_react12.createElement)(
        dist_exports7.Content,
        { className: "vora-credits-panel", side: "top", align: "end", sideOffset: 8, collisionPadding: 8, "aria-label": "\u79EF\u5206\u4E0E\u989D\u5EA6" },
        (0, import_react12.createElement)(
          "div",
          { className: "vora-credits-row" },
          (0, import_react12.createElement)("span", { className: "vora-credits-label" }, "\u79EF\u5206"),
          (0, import_react12.createElement)(
            "span",
            { className: "vora-credits-value", "data-unknown": known ? void 0 : "" },
            known ? (0, import_react12.createElement)(import_react12.Fragment, null, (0, import_react12.createElement)(CreditIris, { size: 15 }), credits.toLocaleString("en-US")) : "\u6682\u65F6\u8BFB\u4E0D\u5230"
          )
        )
      )
    )
  );
}
function AccountLauncher({ store, settings, wide, openSettings, settingsShortcut }) {
  let state = useSession(store);
  (0, import_react12.useEffect)(() => settings.bind(openSettings), [settings, openSettings]);
  let glide = useGlide2(), pill = (0, import_react12.useRef)(null), [open, setOpen] = (0, import_react12.useState)(!1), account = signedIn(state) ? state.session.account : null, name = account?.name ?? "\u672A\u767B\u5F55", sub = account ? account.email ?? "Vora \u8D26\u53F7" : "\u767B\u5F55\u540E\u4F7F\u7528 Vora \u7684\u529F\u80FD", items = [
    account ? null : { id: "sign-in", label: "\u767B\u5F55", glyph: Login03Icon, run: store.requestSignIn },
    { id: "settings", label: "\u8BBE\u7F6E", glyph: Settings02Icon, run: () => openSettings(), shortcut: settingsShortcut?.keys },
    account ? { id: "sign-out", label: "\u9000\u51FA\u767B\u5F55", glyph: Logout03Icon, run: store.signOut } : null
  ].filter(Boolean), trigger = (0, import_react12.createElement)(
    "button",
    { type: "button", className: "vora-account-trigger", "data-wide": wide ? "" : void 0, "aria-label": "\u8D26\u6237\uFF1A".concat(name) },
    wide ? null : (0, import_react12.createElement)(Avatar, { account })
  ), menu = (0, import_react12.createElement)(
    dist_exports5.Root,
    { modal: !1, open, onOpenChange: setOpen },
    // The rail's other icons carry the same tooltip, so the collapsed rail reads as one strip (U-027); it steps aside
    // while the menu, which opens on the same side, is up (KB-264).
    (0, import_react12.createElement)(import_dsh_client_ui_primitives2.Tooltip, { label: name, delayMs: 500, side: "right", disabled: wide || open }, (0, import_react12.createElement)(dist_exports5.Trigger, { asChild: !0 }, trigger)),
    (0, import_react12.createElement)(
      dist_exports5.Portal,
      null,
      (0, import_react12.createElement)(
        dist_exports5.Content,
        { ref: glide, className: "vora-account-menu", side: wide ? "top" : "right", align: wide ? "start" : "end", sideOffset: 8, collisionPadding: 8, loop: !0 },
        (0, import_react12.createElement)("span", { className: "vora-account-glide", "aria-hidden": !0 }),
        items.map((item) => (0, import_react12.createElement)(
          dist_exports5.Item,
          { key: item.id, className: "vora-account-item", [MENU_ROW]: "", "data-item": item.id, disabled: item.id === "sign-out" && state.busy === "sign-out", onSelect: item.run },
          icon3(item.glyph, 16),
          (0, import_react12.createElement)("span", { className: "vora-account-item-label" }, item.label),
          item.shortcut?.length > 0 && (0, import_react12.createElement)(import_dsh_client_ui_primitives2.ShortcutKeys, { keys: item.shortcut })
        ))
      )
    )
  );
  return wide ? (0, import_react12.createElement)(
    "div",
    { className: "vora-account-seat" },
    // dsh-hub puts its update card here, above the seat, so the seat keeps its full width (U-056). It sits outside the
    // pill: the pill's backdrop filter would otherwise limit the card's glass to the pill's own area.
    (0, import_react12.createElement)("div", { className: "vora-account-above", "data-vora-account-above": "" }),
    (0, import_react12.createElement)(
      "div",
      { ref: pill, className: "vora-account", "data-open": open ? "" : void 0 },
      menu,
      (0, import_react12.createElement)(Avatar, { account }),
      (0, import_react12.createElement)("span", { className: "vora-account-name" }, name),
      (0, import_react12.createElement)("span", { className: "vora-account-sub" }, sub),
      account ? (0, import_react12.createElement)(CreditsButton, { credits: state.session.credits, pill }) : null
    )
  ) : menu;
}
function AccountRow({ store }) {
  let state = useSession(store), account = signedIn(state) ? state.session.account : null, credits = state.session?.credits, detail = account ? [account.email ?? "Vora \u8D26\u53F7", Number.isFinite(credits) ? "\u79EF\u5206 ".concat(credits.toLocaleString("en-US")) : null].filter(Boolean).join(" \xB7 ") : "\u767B\u5F55\u540E\u4F7F\u7528 Vora \u7684\u529F\u80FD";
  return (0, import_react12.createElement)(
    "div",
    { className: "vora-settings-account" },
    (0, import_react12.createElement)(Avatar, { account }),
    (0, import_react12.createElement)(
      "div",
      { className: "vora-settings-account-text" },
      (0, import_react12.createElement)("div", { className: "vora-settings-account-name" }, account?.name ?? "\u672A\u767B\u5F55"),
      (0, import_react12.createElement)("div", { className: "vora-settings-account-detail" }, detail)
    ),
    account ? (0, import_react12.createElement)(import_dsh_client_ui_primitives2.Button, { variant: "outline", size: "sm", disabled: state.busy === "sign-out", onClick: store.signOut }, "\u9000\u51FA\u767B\u5F55") : (0, import_react12.createElement)(import_dsh_client_ui_primitives2.Button, { variant: "primary", size: "sm", onClick: store.requestSignIn }, "\u767B\u5F55")
  );
}
function ensureStyles() {
  let id = "dsh-vora-styles";
  if (document.getElementById(id)) return () => {
  };
  let style = document.createElement("style");
  return style.id = id, style.textContent = (STAGE_CSS + STYLES).replaceAll("__GATE_LAYER__", String(2147483e3)), document.head.append(style), () => style.remove();
}
function apply(ctx) {
  let call = createCall(ctx.connection.rpc), store = createSessionStore(call);
  ctx.effect(ensureStyles, "dsh-vora: styles"), ctx.effect(() => {
    let refresh = () => {
      document.visibilityState === "visible" && store.refresh();
    };
    return window.addEventListener("focus", refresh), document.addEventListener("visibilitychange", refresh), () => {
      window.removeEventListener("focus", refresh), document.removeEventListener("visibilitychange", refresh);
    };
  }, "dsh-vora: refresh on return"), store.refresh();
  let GateOverlay = () => (0, import_react12.createElement)(Gate, { store }), settings = createSettingsOpener(), Launcher = (props) => (0, import_react12.createElement)(AccountLauncher, { store, settings, ...props });
  ctx.slots.inject("shell.overlay", () => ctx.slots.register({ name: "shell.overlay", id: "dsh-vora-gate", order: 1e4, label: "Vora \u767B\u5F55" }, GateOverlay)), ctx.slots.inject("settings.launcher", () => ctx.slots.register({ name: "settings.launcher", priority: LAUNCHER_PRIORITY }, Launcher)), ctx.slots.inject("settings.general.item", () => ctx.slots.register({ name: "settings.general.item", id: "vora-account", order: -30 }, () => (0, import_react12.createElement)(AccountRow, { store }))), ctx.provide("voraAccount", Object.freeze({
    subscribe: store.subscribe,
    getSnapshot: () => store.getSnapshot().session,
    requireSignIn() {
      return signedIn(store.getSnapshot()) ? !0 : (store.requestSignIn(), !1);
    }
  })), registerModelAccess(ctx, settings, store);
}
function createSettingsOpener() {
  let open = null;
  return {
    bind(next) {
      return open = next, () => {
        open === next && (open = null);
      };
    },
    open(section) {
      open?.(section);
    }
  };
}
function registerModelAccess(ctx, settings, session) {
  let readiness = createModelReadiness(), account = createDeepSeekAccount();
  registerOnboarding(ctx, readiness), ctx.provide("voraSettings", Object.freeze({ open: settings.open })), ctx.inject(["remote", "remote.account", "accountUi", "locale"], (sub) => {
    sub.effect(() => account.connect({ remote: sub.remote, accountUi: sub.accountUi, locale: () => sub.locale.getSnapshot().active }), "dsh-vora: deepseek account");
  }), ctx.effect(() => {
    let signedIn2 = account.getSnapshot().status === "signed-in";
    return account.subscribe(() => {
      let next = account.getSnapshot().status === "signed-in";
      next !== signedIn2 && (signedIn2 = next, readiness.load());
    });
  }, "dsh-vora: readiness follows the deepseek account"), registerModelSources(ctx, { account, session });
  let openModels = () => settings.open("models"), tasks = null;
  ctx.inject(["assistantTasks"], (sub) => {
    sub.effect(() => (tasks = sub.assistantTasks, () => {
      tasks = null;
    }), "dsh-vora: new tasks");
  });
  let codexWay = () => {
    if (tasks === null) return openModels();
    tasks.startNew({ engine: "codex" }).catch(openModels);
  };
  function useWays() {
    let deepseek = (0, import_react12.useSyncExternalStore)(account.subscribe, account.getSnapshot);
    return [
      { id: "api-key", glyph: MODEL_WAY_GLYPHS.apiKey, label: "\u586B\u5199 API Key", run: openModels },
      deepseek.status === "unavailable" ? null : { id: "deepseek", glyph: MODEL_WAY_GLYPHS.deepseek, label: deepseek.attempt ? "\u7B49\u5F85\u6D4F\u89C8\u5668\u6388\u6743\u2026" : "DeepSeek \u8D26\u53F7\u767B\u5F55", busy: deepseek.attempt !== null, run: account.signIn },
      { id: "codex", glyph: MODEL_WAY_GLYPHS.codex, label: "\u7528\u672C\u673A Codex", run: codexWay }
    ].filter(Boolean);
  }
  ctx.inject(["sessions"], (sub) => registerHeroStart(sub, { readiness, useWays }));
}

    })(module, exports, require)
    return module.exports
  },
})
