// Generated from packages/dsh-agent-desktop/dsh/client.source.js by scripts/build-clients.mjs.
// Edit the source file, then run npm run build:clients.
window.__ModuleLoader__.load({
  id: "@dsh-plugins/dsh-agent-desktop",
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

// packages/dsh-agent-desktop/dsh/client.source.js
var client_source_exports = {};
__export(client_source_exports, {
  DesktopPermissionRemote: () => DesktopPermissionRemote,
  PermissionRows: () => PermissionRows,
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(client_source_exports);
var import_react2 = __toESM(require("react"), 1);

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
  let Slot2 = React2.forwardRef((props, forwardedRef) => {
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
  return Slot2.displayName = "".concat(ownerName, ".Slot"), Slot2;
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
  let Slot2 = createSlot("Primitive.".concat(node)), Node2 = React3.forwardRef((props, forwardedRef) => {
    let { asChild, ...primitiveProps } = props, Comp = asChild ? Slot2 : node;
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
    let index = defaultContexts.length;
    defaultContexts = [...defaultContexts, defaultContext];
    let Provider = /* @__PURE__ */ __name4((props) => {
      let { scope, children, ...context } = props, Context = scope?.[scopeName]?.[index] || BaseContext, value = React4.useMemo(() => context, Object.values(context));
      return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Context.Provider, { value, children });
    }, "Provider");
    Provider.displayName = rootComponentName + "Provider";
    function useContext22(consumerName, scope, options2 = {}) {
      let { optional = !1 } = options2, Context = scope?.[scopeName]?.[index] || BaseContext, context = React4.useContext(Context);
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

// node_modules/@radix-ui/primitive/dist/index.mjs
var __defProp6 = Object.defineProperty, __name5 = (target, value) => __defProp6(target, "name", { value, configurable: !0 }), canUseDOM = !!(typeof window < "u" && window.document && window.document.createElement);
function composeEventHandlers(originalEventHandler, ourEventHandler, { checkForDefaultPrevented = !0 } = {}) {
  return /* @__PURE__ */ __name5(function(event) {
    if (originalEventHandler?.(event), checkForDefaultPrevented === !1 || !event || !event.defaultPrevented)
      return ourEventHandler?.(event);
  }, "handleEvent");
}
__name5(composeEventHandlers, "composeEventHandlers");
function getOwnerWindow(element) {
  if (!canUseDOM)
    throw new Error("Cannot access window outside of the DOM");
  return element?.ownerDocument?.defaultView ?? window;
}
__name5(getOwnerWindow, "getOwnerWindow");
function getOwnerDocument(element) {
  if (!canUseDOM)
    throw new Error("Cannot access document outside of the DOM");
  return element?.ownerDocument ?? document;
}
__name5(getOwnerDocument, "getOwnerDocument");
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
__name5(getActiveElement, "getActiveElement");
function isFrame(element) {
  return element.tagName === "IFRAME";
}
__name5(isFrame, "isFrame");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React7 = __toESM(require("react"), 1);

// node_modules/@radix-ui/primitive/dist/internal/is-development.false.mjs
var IS_DEVELOPMENT = !1;

// node_modules/@radix-ui/react-use-layout-effect/dist/index.mjs
var React5 = __toESM(require("react"), 1), useLayoutEffect2 = globalThis?.document ? React5.useLayoutEffect : () => {
};

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var React22 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-effect-event/dist/index.mjs
var React6 = __toESM(require("react"), 1), __defProp7 = Object.defineProperty, __name6 = (target, value) => __defProp7(target, "name", { value, configurable: !0 }), useReactEffectEvent = React6[" useEffectEvent ".trim().toString()], useReactInsertionEffect = React6[" useInsertionEffect ".trim().toString()];
function useEffectEvent(callback) {
  if (typeof useReactEffectEvent == "function")
    return useReactEffectEvent(callback);
  let ref = React6.useRef(() => {
    throw new Error("Cannot call an event handler while rendering.");
  });
  return typeof useReactInsertionEffect == "function" ? useReactInsertionEffect(() => {
    ref.current = callback;
  }) : useLayoutEffect2(() => {
    ref.current = callback;
  }), React6.useMemo(() => ((...args) => ref.current?.(...args)), []);
}
__name6(useEffectEvent, "useEffectEvent");

// node_modules/@radix-ui/react-use-controllable-state/dist/index.mjs
var __defProp8 = Object.defineProperty, __name7 = (target, value) => __defProp8(target, "name", { value, configurable: !0 }), useInsertionEffect = React7[" useInsertionEffect ".trim().toString()] || useLayoutEffect2;
function useControllableState({
  prop,
  defaultProp,
  onChange = /* @__PURE__ */ __name7(() => {
  }, "onChange"),
  caller
}) {
  let [uncontrolledProp, setUncontrolledProp, onChangeRef] = useUncontrolledState({
    defaultProp,
    onChange
  }), isControlled = prop !== void 0, value = isControlled ? prop : uncontrolledProp;
  if (IS_DEVELOPMENT) {
    let isControlledRef = React7.useRef(prop !== void 0);
    React7.useEffect(() => {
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
  let setValue = React7.useCallback(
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
__name7(useControllableState, "useControllableState");
function useUncontrolledState({
  defaultProp,
  onChange
}) {
  let [value, setValue] = React7.useState(defaultProp), prevValueRef = React7.useRef(value), onChangeRef = React7.useRef(onChange);
  return useInsertionEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]), React7.useEffect(() => {
    prevValueRef.current !== value && (onChangeRef.current?.(value), prevValueRef.current = value);
  }, [value, prevValueRef]), [value, setValue, onChangeRef];
}
__name7(useUncontrolledState, "useUncontrolledState");
function isFunction(value) {
  return typeof value == "function";
}
__name7(isFunction, "isFunction");
var SYNC_STATE = /* @__PURE__ */ Symbol("RADIX:SYNC_STATE");
function useControllableStateReducer(reducer, userArgs, initialArg, init) {
  let { prop: controlledState, defaultProp, onChange: onChangeProp, caller } = userArgs, isControlled = controlledState !== void 0, onChange = useEffectEvent(onChangeProp);
  if (IS_DEVELOPMENT) {
    let isControlledRef = React22.useRef(controlledState !== void 0);
    React22.useEffect(() => {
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
  let [internalState, dispatch] = React22.useReducer(
    (state2, action) => {
      if (action.type === SYNC_STATE)
        return { ...state2, state: action.state };
      let next = reducer(state2, action);
      return isControlled && !Object.is(next.state, state2.state) && onChange(next.state), next;
    },
    ...args
  ), uncontrolledState = internalState.state, prevValueRef = React22.useRef(uncontrolledState);
  React22.useEffect(() => {
    prevValueRef.current !== uncontrolledState && (prevValueRef.current = uncontrolledState, isControlled || onChange(uncontrolledState));
  }, [uncontrolledState, prevValueRef, isControlled]);
  let state = React22.useMemo(() => controlledState !== void 0 ? { ...internalState, state: controlledState } : internalState, [internalState, controlledState]);
  return React22.useEffect(() => {
    isControlled && !Object.is(controlledState, internalState.state) && dispatch({ type: SYNC_STATE, state: controlledState });
  }, [controlledState, internalState.state, isControlled]), [state, dispatch];
}
__name7(useControllableStateReducer, "useControllableStateReducer");

// node_modules/@radix-ui/react-presence/dist/index.mjs
var React23 = __toESM(require("react"), 1);
var React8 = __toESM(require("react"), 1), __defProp9 = Object.defineProperty, __name8 = (target, value) => __defProp9(target, "name", { value, configurable: !0 });
function useStateMachine(initialState, machine) {
  return React8.useReducer((state, event) => machine[state][event] ?? state, initialState);
}
__name8(useStateMachine, "useStateMachine");
var Presence = /* @__PURE__ */ __name8((props) => {
  let { present, children } = props, presence = usePresence(present), child = typeof children == "function" ? children({ present: presence.isPresent }) : React23.Children.only(children), ref = useStableComposedRefs(presence.ref, getElementRef2(child));
  return typeof children == "function" || presence.isPresent ? React23.cloneElement(child, { ref }) : null;
}, "Presence");
function usePresence(present) {
  let [node, setNode] = React23.useState(), stylesRef = React23.useRef(null), prevPresentRef = React23.useRef(present), prevAnimationNameRef = React23.useRef("none"), mountAnimationNameRef = React23.useRef(void 0), initialState = present ? "mounted" : "unmounted", [state, send] = useStateMachine(initialState, {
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
  return React23.useEffect(() => {
    state === "mounted" ? (prevAnimationNameRef.current = mountAnimationNameRef.current ?? getAnimationName(stylesRef.current), mountAnimationNameRef.current = void 0) : prevAnimationNameRef.current = "none";
  }, [state]), useLayoutEffect2(() => {
    let styles = stylesRef.current, wasPresent = prevPresentRef.current;
    if (wasPresent !== present) {
      let prevAnimationName = prevAnimationNameRef.current, currentAnimationName = getAnimationName(styles);
      present ? (mountAnimationNameRef.current = currentAnimationName, send("MOUNT")) : currentAnimationName === "none" || styles?.display === "none" ? send("UNMOUNT") : send(wasPresent && prevAnimationName !== currentAnimationName ? "ANIMATION_OUT" : "UNMOUNT"), prevPresentRef.current = present;
    }
  }, [present, send]), useLayoutEffect2(() => {
    if (node) {
      let timeoutId, ownerWindow = node.ownerDocument.defaultView ?? window, handleAnimationEnd = /* @__PURE__ */ __name8((event) => {
        let isCurrentAnimation = getAnimationName(stylesRef.current).includes(CSS.escape(event.animationName));
        if (event.target === node && isCurrentAnimation && (send("ANIMATION_END"), !prevPresentRef.current)) {
          let currentFillMode = node.style.animationFillMode;
          node.style.animationFillMode = "forwards", timeoutId = ownerWindow.setTimeout(() => {
            node.style.animationFillMode === "forwards" && (node.style.animationFillMode = currentFillMode);
          });
        }
      }, "handleAnimationEnd"), handleAnimationStart = /* @__PURE__ */ __name8((event) => {
        event.target === node && (prevAnimationNameRef.current = getAnimationName(stylesRef.current));
      }, "handleAnimationStart");
      return node.addEventListener("animationstart", handleAnimationStart), node.addEventListener("animationcancel", handleAnimationEnd), node.addEventListener("animationend", handleAnimationEnd), () => {
        ownerWindow.clearTimeout(timeoutId), node.removeEventListener("animationstart", handleAnimationStart), node.removeEventListener("animationcancel", handleAnimationEnd), node.removeEventListener("animationend", handleAnimationEnd);
      };
    } else
      send("ANIMATION_END");
  }, [node, send]), {
    isPresent: ["mounted", "unmountSuspended"].includes(state),
    ref: React23.useCallback((node2) => {
      if (node2) {
        let styles = getComputedStyle(node2);
        stylesRef.current = styles, mountAnimationNameRef.current = getAnimationName(styles);
      } else
        stylesRef.current = null;
      setNode(node2);
    }, [])
  };
}
__name8(usePresence, "usePresence");
function setRef2(ref, value) {
  if (typeof ref == "function")
    return ref(value);
  ref != null && (ref.current = value);
}
__name8(setRef2, "setRef");
function useStableComposedRefs(...refs) {
  let refsRef = React23.useRef(refs);
  return refsRef.current = refs, React23.useCallback((node) => {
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
__name8(useStableComposedRefs, "useStableComposedRefs");
function getAnimationName(styles) {
  return styles?.animationName || "none";
}
__name8(getAnimationName, "getAnimationName");
function getElementRef2(element) {
  let getter = Object.getOwnPropertyDescriptor(element.props, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning;
  return mayWarn ? element.ref : (getter = Object.getOwnPropertyDescriptor(element, "ref")?.get, mayWarn = getter && "isReactWarning" in getter && getter.isReactWarning, mayWarn ? element.props.ref : element.props.ref || element.ref);
}
__name8(getElementRef2, "getElementRef");

// node_modules/@radix-ui/react-id/dist/index.mjs
var React9 = __toESM(require("react"), 1);
var __defProp10 = Object.defineProperty, __name9 = (target, value) => __defProp10(target, "name", { value, configurable: !0 }), useReactId = React9[" useId ".trim().toString()] || (() => {
}), count = 0;
function useId(deterministicId) {
  let [id, setId] = React9.useState(useReactId());
  return useLayoutEffect2(() => {
    deterministicId || setId((reactId) => reactId ?? String(count++));
  }, [deterministicId]), deterministicId || (id ? "radix-".concat(id) : "");
}
__name9(useId, "useId");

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
var React24 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var React11 = __toESM(require("react"), 1);

// node_modules/@radix-ui/react-use-callback-ref/dist/index.mjs
var React10 = __toESM(require("react"), 1), __defProp11 = Object.defineProperty, __name10 = (target, value) => __defProp11(target, "name", { value, configurable: !0 });
function useCallbackRef(callback) {
  let callbackRef = React10.useRef(callback);
  return React10.useEffect(() => {
    callbackRef.current = callback;
  }), React10.useMemo(() => ((...args) => callbackRef.current?.(...args)), []);
}
__name10(useCallbackRef, "useCallbackRef");

// node_modules/@radix-ui/react-dismissable-layer/dist/index.mjs
var import_jsx_runtime3 = require("react/jsx-runtime"), __defProp12 = Object.defineProperty, __name11 = (target, value) => __defProp12(target, "name", { value, configurable: !0 }), CONTEXT_UPDATE = "dismissableLayer.update", POINTER_DOWN_OUTSIDE = "dismissableLayer.pointerDownOutside", FOCUS_OUTSIDE = "dismissableLayer.focusOutside", originalBodyPointerEvents, DismissableLayerContext = React11.createContext({
  layers: /* @__PURE__ */ new Set(),
  layersWithOutsidePointerEventsDisabled: /* @__PURE__ */ new Set(),
  branches: /* @__PURE__ */ new Set(),
  // Outside elements that belong to a layer's own dismiss affordance (eg, a
  // dialog overlay). Pressing them should dismiss the layer regardless of
  // whether or not they stop propagation.
  //
  // See https://github.com/radix-ui/primitives/issues/3346
  dismissableSurfaces: /* @__PURE__ */ new Set()
}), DismissableLayer = /* @__PURE__ */ React11.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name11(function(props, forwardedRef) {
    let {
      disableOutsidePointerEvents = !1,
      deferPointerDownOutside = !1,
      onEscapeKeyDown,
      onPointerDownOutside,
      onFocusOutside,
      onInteractOutside,
      onDismiss,
      ...layerProps
    } = props, context = React11.useContext(DismissableLayerContext), [node, setNode] = React11.useState(null), ownerDocument = node?.ownerDocument ?? globalThis?.document, [, force] = React11.useState({}), composedRefs = useComposedRefs(forwardedRef, setNode), layers = Array.from(context.layers), [highestLayerWithOutsidePointerEventsDisabled] = [
      ...context.layersWithOutsidePointerEventsDisabled
    ].slice(-1), highestLayerWithOutsidePointerEventsDisabledIndex = highestLayerWithOutsidePointerEventsDisabled ? layers.indexOf(highestLayerWithOutsidePointerEventsDisabled) : -1, index = node ? layers.indexOf(node) : -1, isBodyPointerEventsDisabled = context.layersWithOutsidePointerEventsDisabled.size > 0, isPointerEventsEnabled = index >= highestLayerWithOutsidePointerEventsDisabledIndex, isDeferredPointerDownOutsideRef = React11.useRef(!1), pointerDownOutside = usePointerDownOutside(
      (event) => {
        onPointerDownOutside?.(event), onInteractOutside?.(event), event.defaultPrevented || onDismiss?.();
      },
      {
        ownerDocument,
        deferPointerDownOutside,
        isDeferredPointerDownOutsideRef,
        dismissableSurfaces: context.dismissableSurfaces,
        shouldHandlePointerDownOutside: React11.useCallback(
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
    }, ownerDocument), isHighestLayer = node ? index === layers.length - 1 : !1, handleKeyDown = useCallbackRef((event) => {
      event.key === "Escape" && (onEscapeKeyDown?.(event), !event.defaultPrevented && onDismiss && (event.preventDefault(), onDismiss()));
    });
    return React11.useEffect(() => {
      if (isHighestLayer)
        return ownerDocument.addEventListener("keydown", handleKeyDown, { capture: !0 }), () => ownerDocument.removeEventListener("keydown", handleKeyDown, { capture: !0 });
    }, [ownerDocument, isHighestLayer, handleKeyDown]), React11.useEffect(() => {
      if (node)
        return disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.size === 0 && (originalBodyPointerEvents = ownerDocument.body.style.pointerEvents, ownerDocument.body.style.pointerEvents = "none"), context.layersWithOutsidePointerEventsDisabled.add(node)), context.layers.add(node), dispatchUpdate(), () => {
          disableOutsidePointerEvents && (context.layersWithOutsidePointerEventsDisabled.delete(node), context.layersWithOutsidePointerEventsDisabled.size === 0 && (ownerDocument.body.style.pointerEvents = originalBodyPointerEvents));
        };
    }, [node, ownerDocument, disableOutsidePointerEvents, context]), React11.useEffect(() => () => {
      node && (context.layers.delete(node), context.layersWithOutsidePointerEventsDisabled.delete(node), dispatchUpdate());
    }, [node, context]), React11.useEffect(() => {
      let handleUpdate = /* @__PURE__ */ __name11(() => force({}), "handleUpdate");
      return document.addEventListener(CONTEXT_UPDATE, handleUpdate), () => document.removeEventListener(CONTEXT_UPDATE, handleUpdate);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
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
  let context = React11.useContext(DismissableLayerContext), [node, setNode] = React11.useState(null);
  return React11.useEffect(() => {
    if (node)
      return context.dismissableSurfaces.add(node), () => {
        context.dismissableSurfaces.delete(node);
      };
  }, [node, context.dismissableSurfaces]), setNode;
}
__name11(useDismissableLayerSurface, "useDismissableLayerSurface");
var IS_TRUE = /* @__PURE__ */ __name11(() => !0, "IS_TRUE");
function usePointerDownOutside(onPointerDownOutside, args) {
  let {
    ownerDocument = globalThis?.document,
    deferPointerDownOutside = !1,
    isDeferredPointerDownOutsideRef,
    dismissableSurfaces,
    shouldHandlePointerDownOutside = IS_TRUE
  } = args, handlePointerDownOutside = useCallbackRef(onPointerDownOutside), isPointerInsideReactTreeRef = React11.useRef(!1), isPointerDownOutsideRef = React11.useRef(!1), interceptedOutsideInteractionEventsRef = React11.useRef(/* @__PURE__ */ new Map()), handleClickRef = React11.useRef(() => {
  });
  return React11.useEffect(() => {
    function resetOutsideInteraction() {
      isPointerDownOutsideRef.current = !1, isDeferredPointerDownOutsideRef.current = !1, interceptedOutsideInteractionEventsRef.current.clear();
    }
    __name11(resetOutsideInteraction, "resetOutsideInteraction");
    function isOutsideInteractionIntercepted() {
      return Array.from(interceptedOutsideInteractionEventsRef.current.values()).some(Boolean);
    }
    __name11(isOutsideInteractionIntercepted, "isOutsideInteractionIntercepted");
    function handleInteractionCapture(event) {
      if (!isPointerDownOutsideRef.current)
        return;
      let target = event.target;
      target instanceof Node && [...dismissableSurfaces].some((surface) => surface.contains(target)) || interceptedOutsideInteractionEventsRef.current.set(event.type, !0), event.type === "click" && window.setTimeout(() => {
        isPointerDownOutsideRef.current && handleClickRef.current();
      }, 0);
    }
    __name11(handleInteractionCapture, "handleInteractionCapture");
    function handleInteractionBubble(event) {
      isPointerDownOutsideRef.current && interceptedOutsideInteractionEventsRef.current.set(event.type, !1);
    }
    __name11(handleInteractionBubble, "handleInteractionBubble");
    let handlePointerDown = /* @__PURE__ */ __name11((event) => {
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
        if (__name11(handleAndDispatchPointerDownOutsideEvent2, "handleAndDispatchPointerDownOutsideEvent"), !shouldHandlePointerDownOutside(event.target)) {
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
    onPointerDownCapture: /* @__PURE__ */ __name11(() => isPointerInsideReactTreeRef.current = !0, "onPointerDownCapture")
  };
}
__name11(usePointerDownOutside, "usePointerDownOutside");
function useFocusOutside(onFocusOutside, ownerDocument = globalThis?.document) {
  let handleFocusOutside = useCallbackRef(onFocusOutside), isFocusInsideReactTreeRef = React11.useRef(!1);
  return React11.useEffect(() => {
    let handleFocus = /* @__PURE__ */ __name11((event) => {
      event.target && !isFocusInsideReactTreeRef.current && handleAndDispatchCustomEvent(FOCUS_OUTSIDE, handleFocusOutside, { originalEvent: event }, {
        discrete: !1
      });
    }, "handleFocus");
    return ownerDocument.addEventListener("focusin", handleFocus), () => ownerDocument.removeEventListener("focusin", handleFocus);
  }, [ownerDocument, handleFocusOutside]), {
    onFocusCapture: /* @__PURE__ */ __name11(() => isFocusInsideReactTreeRef.current = !0, "onFocusCapture"),
    onBlurCapture: /* @__PURE__ */ __name11(() => isFocusInsideReactTreeRef.current = !1, "onBlurCapture")
  };
}
__name11(useFocusOutside, "useFocusOutside");
function dispatchUpdate() {
  let event = new CustomEvent(CONTEXT_UPDATE);
  document.dispatchEvent(event);
}
__name11(dispatchUpdate, "dispatchUpdate");
function handleAndDispatchCustomEvent(name, handler, detail, { discrete }) {
  let target = detail.originalEvent.target, event = new CustomEvent(name, { bubbles: !1, cancelable: !0, detail });
  handler && target.addEventListener(name, handler, { once: !0 }), discrete ? dispatchDiscreteCustomEvent(target, event) : target.dispatchEvent(event);
}
__name11(handleAndDispatchCustomEvent, "handleAndDispatchCustomEvent");

// node_modules/@radix-ui/react-focus-scope/dist/index.mjs
var React12 = __toESM(require("react"), 1);
var import_jsx_runtime4 = require("react/jsx-runtime"), __defProp13 = Object.defineProperty, __name12 = (target, value) => __defProp13(target, "name", { value, configurable: !0 }), AUTOFOCUS_ON_MOUNT = "focusScope.autoFocusOnMount", AUTOFOCUS_ON_UNMOUNT = "focusScope.autoFocusOnUnmount", EVENT_OPTIONS = { bubbles: !1, cancelable: !0 }, FocusScope = /* @__PURE__ */ React12.forwardRef(
  /* @__PURE__ */ __name12(function(props, forwardedRef) {
    let {
      loop = !1,
      trapped = !1,
      onMountAutoFocus: onMountAutoFocusProp,
      onUnmountAutoFocus: onUnmountAutoFocusProp,
      ...scopeProps
    } = props, [container, setContainer] = React12.useState(null), onMountAutoFocus = useCallbackRef(onMountAutoFocusProp), onUnmountAutoFocus = useCallbackRef(onUnmountAutoFocusProp), lastFocusedElementRef = React12.useRef(null), composedRefs = useComposedRefs(forwardedRef, setContainer), focusScope = React12.useRef({
      paused: !1,
      pause() {
        this.paused = !0;
      },
      resume() {
        this.paused = !1;
      }
    }).current;
    React12.useEffect(() => {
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
        __name12(handleFocusIn2, "handleFocusIn"), __name12(handleFocusOut2, "handleFocusOut"), __name12(handleMutations2, "handleMutations"), document.addEventListener("focusin", handleFocusIn2), document.addEventListener("focusout", handleFocusOut2);
        let mutationObserver = new MutationObserver(handleMutations2);
        return container && mutationObserver.observe(container, { childList: !0, subtree: !0 }), () => {
          document.removeEventListener("focusin", handleFocusIn2), document.removeEventListener("focusout", handleFocusOut2), mutationObserver.disconnect();
        };
      }
    }, [trapped, container, focusScope.paused]), React12.useEffect(() => {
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
    let handleKeyDown = React12.useCallback(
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
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Primitive.div, { tabIndex: -1, ...scopeProps, ref: composedRefs, onKeyDown: handleKeyDown });
  }, "FocusScope")
);
function focusFirst(candidates, { select = !1 } = {}) {
  let previouslyFocusedElement = document.activeElement;
  for (let candidate of candidates)
    if (focus(candidate, { select }), document.activeElement !== previouslyFocusedElement) return;
}
__name12(focusFirst, "focusFirst");
function getTabbableEdges(container) {
  let candidates = getTabbableCandidates(container), first = findVisible(candidates, container), last = findVisible(candidates.reverse(), container);
  return [first, last];
}
__name12(getTabbableEdges, "getTabbableEdges");
function getTabbableCandidates(container) {
  let nodes = [], walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode: /* @__PURE__ */ __name12((node) => {
      let isHiddenInput = node.tagName === "INPUT" && node.type === "hidden";
      return node.disabled || node.hidden || isHiddenInput ? NodeFilter.FILTER_SKIP : node.tabIndex >= 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }, "acceptNode")
  });
  for (; walker.nextNode(); ) nodes.push(walker.currentNode);
  return nodes;
}
__name12(getTabbableCandidates, "getTabbableCandidates");
function findVisible(elements, container) {
  let canUseCheckVisibility = typeof container.checkVisibility == "function" && container.checkVisibility({ checkVisibilityCSS: !0 });
  for (let element of elements)
    if (!(canUseCheckVisibility ? !element.checkVisibility({ checkVisibilityCSS: !0 }) : isHidden(element, { upTo: container })))
      return element;
}
__name12(findVisible, "findVisible");
function isHidden(node, { upTo }) {
  if (getComputedStyle(node).visibility === "hidden") return !0;
  for (; node; ) {
    if (upTo !== void 0 && node === upTo) return !1;
    if (getComputedStyle(node).display === "none") return !0;
    node = node.parentElement;
  }
  return !1;
}
__name12(isHidden, "isHidden");
function isSelectableInput(element) {
  return element instanceof HTMLInputElement && "select" in element;
}
__name12(isSelectableInput, "isSelectableInput");
function focus(element, { select = !1 } = {}) {
  if (element && element.focus) {
    let previouslyFocusedElement = document.activeElement;
    element.focus({ preventScroll: !0 }), element !== previouslyFocusedElement && isSelectableInput(element) && select && element.select();
  }
}
__name12(focus, "focus");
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
__name12(createFocusScopesStack, "createFocusScopesStack");
function arrayRemove(array, item) {
  let updatedArray = [...array], index = updatedArray.indexOf(item);
  return index !== -1 && updatedArray.splice(index, 1), updatedArray;
}
__name12(arrayRemove, "arrayRemove");
function removeLinks(items) {
  return items.filter((item) => item.tagName !== "A");
}
__name12(removeLinks, "removeLinks");

// node_modules/@radix-ui/react-portal/dist/index.mjs
var React13 = __toESM(require("react"), 1), ReactDOM2 = __toESM(require("react-dom"), 1);
var import_jsx_runtime5 = require("react/jsx-runtime"), __defProp14 = Object.defineProperty, __name13 = (target, value) => __defProp14(target, "name", { value, configurable: !0 }), Portal = /* @__PURE__ */ React13.forwardRef(
  /* @__PURE__ */ __name13(function(props, forwardedRef) {
    let { container: containerProp, ...portalProps } = props, [mounted, setMounted] = React13.useState(!1);
    useLayoutEffect2(() => setMounted(!0), []);
    let container = containerProp || mounted && globalThis?.document?.body;
    return container ? ReactDOM2.createPortal(/* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Primitive.div, { ...portalProps, ref: forwardedRef }), container) : null;
  }, "Portal")
);

// node_modules/@radix-ui/react-focus-guards/dist/index.mjs
var React14 = __toESM(require("react"), 1), __defProp15 = Object.defineProperty, __name14 = (target, value) => __defProp15(target, "name", { value, configurable: !0 }), count2 = 0, guards = null;
function FocusGuards(props) {
  return useFocusGuards(), props.children;
}
__name14(FocusGuards, "FocusGuards");
function useFocusGuards() {
  React14.useEffect(() => {
    guards || (guards = { start: createFocusGuard(), end: createFocusGuard() });
    let { start, end } = guards;
    return document.body.firstElementChild !== start && document.body.insertAdjacentElement("afterbegin", start), document.body.lastElementChild !== end && document.body.insertAdjacentElement("beforeend", end), count2++, () => {
      count2 === 1 && (guards?.start.remove(), guards?.end.remove(), guards = null), count2 = Math.max(0, count2 - 1);
    };
  }, []);
}
__name14(useFocusGuards, "useFocusGuards");
function createFocusGuard() {
  let element = document.createElement("span");
  return element.setAttribute("data-radix-focus-guard", ""), element.tabIndex = 0, element.style.outline = "none", element.style.opacity = "0", element.style.position = "fixed", element.style.pointerEvents = "none", element;
}
__name14(createFocusGuard, "createFocusGuard");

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
var React21 = __toESM(require("react"));

// node_modules/react-remove-scroll/dist/es2015/UI.js
var React17 = __toESM(require("react"));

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
var React15 = __toESM(require("react"));
var useIsomorphicLayoutEffect = typeof window < "u" ? React15.useLayoutEffect : React15.useEffect, currentValues = /* @__PURE__ */ new WeakMap();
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
var React16 = __toESM(require("react")), SideCar = function(_a) {
  var sideCar = _a.sideCar, rest = __rest(_a, ["sideCar"]);
  if (!sideCar)
    throw new Error("Sidecar: please provide `sideCar` property to import the right car");
  var Target = sideCar.read();
  if (!Target)
    throw new Error("Sidecar medium not found");
  return React16.createElement(Target, __assign({}, rest));
};
SideCar.isSideCarExport = !0;
function exportSidecar(medium, exported) {
  return medium.useMedium(exported), SideCar;
}

// node_modules/react-remove-scroll/dist/es2015/medium.js
var effectCar = createSidecarMedium();

// node_modules/react-remove-scroll/dist/es2015/UI.js
var nothing = function() {
}, RemoveScroll = React17.forwardRef(function(props, parentRef) {
  var ref = React17.useRef(null), _a = React17.useState({
    onScrollCapture: nothing,
    onWheelCapture: nothing,
    onTouchMoveCapture: nothing
  }), callbacks = _a[0], setCallbacks = _a[1], forwardProps = props.forwardProps, children = props.children, className = props.className, removeScrollBar = props.removeScrollBar, enabled = props.enabled, shards = props.shards, sideCar = props.sideCar, noRelative = props.noRelative, noIsolation = props.noIsolation, inert = props.inert, allowPinchZoom = props.allowPinchZoom, _b = props.as, Container = _b === void 0 ? "div" : _b, gapMode = props.gapMode, rest = __rest(props, ["forwardProps", "children", "className", "removeScrollBar", "enabled", "shards", "sideCar", "noRelative", "noIsolation", "inert", "allowPinchZoom", "as", "gapMode"]), SideCar2 = sideCar, containerRef = useMergeRefs([ref, parentRef]), containerProps = __assign(__assign({}, rest), callbacks);
  return React17.createElement(
    React17.Fragment,
    null,
    enabled && React17.createElement(SideCar2, { sideCar: effectCar, removeScrollBar, shards, noRelative, noIsolation, inert, setCallbacks, allowPinchZoom: !!allowPinchZoom, lockRef: ref, gapMode }),
    forwardProps ? React17.cloneElement(React17.Children.only(children), __assign(__assign({}, containerProps), { ref: containerRef })) : React17.createElement(Container, __assign({}, containerProps, { className, ref: containerRef }), children)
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
var React20 = __toESM(require("react"));

// node_modules/react-remove-scroll-bar/dist/es2015/component.js
var React19 = __toESM(require("react"));

// node_modules/react-style-singleton/dist/es2015/hook.js
var React18 = __toESM(require("react"));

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
    React18.useEffect(function() {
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
  React19.useEffect(function() {
    return document.body.setAttribute(lockAttribute, (getCurrentUseCounter() + 1).toString()), function() {
      var newCounter = getCurrentUseCounter() - 1;
      newCounter <= 0 ? document.body.removeAttribute(lockAttribute) : document.body.setAttribute(lockAttribute, newCounter.toString());
    };
  }, []);
}, RemoveScrollBar = function(_a) {
  var noRelative = _a.noRelative, noImportant = _a.noImportant, _b = _a.gapMode, gapMode = _b === void 0 ? "margin" : _b;
  useLockAttribute();
  var gap = React19.useMemo(function() {
    return getGapWidth(gapMode);
  }, [gapMode]);
  return React19.createElement(Style, { styles: getStyles(gap, !noRelative, gapMode, noImportant ? "" : "!important") });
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
  var shouldPreventQueue = React20.useRef([]), touchStartRef = React20.useRef([0, 0]), activeAxis = React20.useRef(), id = React20.useState(idCounter++)[0], Style2 = React20.useState(styleSingleton)[0], lastProps = React20.useRef(props);
  React20.useEffect(function() {
    lastProps.current = props;
  }, [props]), React20.useEffect(function() {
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
  var shouldCancelEvent = React20.useCallback(function(event, parent) {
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
  }, []), shouldPrevent = React20.useCallback(function(_event) {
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
  }, []), shouldCancel = React20.useCallback(function(name, delta, target, should) {
    var event = { name, delta, target, should, shadowParent: getOutermostShadowParent(target) };
    shouldPreventQueue.current.push(event), setTimeout(function() {
      shouldPreventQueue.current = shouldPreventQueue.current.filter(function(e) {
        return e !== event;
      });
    }, 1);
  }, []), scrollTouchStart = React20.useCallback(function(event) {
    touchStartRef.current = getTouchXY(event), activeAxis.current = void 0;
  }, []), scrollWheel = React20.useCallback(function(event) {
    shouldCancel(event.type, getDeltaXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []), scrollTouchMove = React20.useCallback(function(event) {
    shouldCancel(event.type, getTouchXY(event), event.target, shouldCancelEvent(event, props.lockRef.current));
  }, []);
  React20.useEffect(function() {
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
  return React20.createElement(
    React20.Fragment,
    null,
    inert ? React20.createElement(Style2, { styles: generateStyle(id) }) : null,
    removeScrollBar ? React20.createElement(RemoveScrollBar, { noRelative: props.noRelative, gapMode: props.gapMode }) : null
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
var ReactRemoveScroll = React21.forwardRef(function(props, ref) {
  return React21.createElement(RemoveScroll, __assign({}, props, { ref, sideCar: sidecar_default }));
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
var import_jsx_runtime6 = require("react/jsx-runtime"), __defProp16 = Object.defineProperty, __name15 = (target, value) => __defProp16(target, "name", { value, configurable: !0 }), DIALOG_NAME = "Dialog", [createDialogContext, createDialogScope] = createContextScope(DIALOG_NAME), [DialogProvider, useDialogContext] = createDialogContext(DIALOG_NAME), Dialog = /* @__PURE__ */ __name15((props) => {
  let {
    __scopeDialog,
    children,
    open: openProp,
    defaultOpen,
    onOpenChange,
    modal = !0
  } = props, triggerRef = React24.useRef(null), contentRef = React24.useRef(null), [open, setOpen] = useControllableState({
    prop: openProp,
    defaultProp: defaultOpen ?? !1,
    onChange: onOpenChange,
    caller: DIALOG_NAME
  }), [titleCount, setTitleCount] = React24.useState(0), [descriptionCount, setDescriptionCount] = React24.useState(0);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
      onOpenToggle: React24.useCallback(() => setOpen((prevOpen) => !prevOpen), [setOpen]),
      modal,
      children
    }
  );
}, "Dialog"), TRIGGER_NAME = "DialogTrigger", DialogTrigger = /* @__PURE__ */ React24.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...triggerProps } = props, context = useDialogContext(TRIGGER_NAME, __scopeDialog), composedTriggerRef = useComposedRefs(forwardedRef, context.triggerRef);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
}), DialogPortal = /* @__PURE__ */ __name15((props) => {
  let { __scopeDialog, forceMount, children, container } = props, context = useDialogContext(PORTAL_NAME, __scopeDialog);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(PortalProvider, { scope: __scopeDialog, forceMount, children: React24.Children.map(children, (child) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Portal, { asChild: !0, container, children: child }) })) });
}, "DialogPortal"), OVERLAY_NAME = "DialogOverlay", DialogOverlay = /* @__PURE__ */ React24.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let portalContext = usePortalContext(OVERLAY_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, props.__scopeDialog);
    return context.modal ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Presence, { present: forceMount || context.open, children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DialogOverlayImpl, { ...overlayProps, ref: forwardedRef }) }) : null;
  }, "DialogOverlay")
), Slot = createSlot("DialogOverlay.RemoveScroll"), DialogOverlayImpl = /* @__PURE__ */ React24.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...overlayProps } = props, context = useDialogContext(OVERLAY_NAME, __scopeDialog), registerDismissableSurface = useDismissableLayerSurface(), composedRefs = useComposedRefs(forwardedRef, registerDismissableSurface);
    return (
      // Make sure `Content` is scrollable even when it doesn't live inside `RemoveScroll`
      // ie. when `Overlay` and `Content` are siblings
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Combination_default, { as: Slot, allowPinchZoom: !0, shards: [context.contentRef], children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), CONTENT_NAME = "DialogContent", DialogContent = /* @__PURE__ */ React24.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let portalContext = usePortalContext(CONTENT_NAME, props.__scopeDialog), { forceMount = portalContext.forceMount, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, props.__scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Presence, { present: forceMount || context.open, children: context.modal ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DialogContentModal, { ...contentProps, ref: forwardedRef }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(DialogContentNonModal, { ...contentProps, ref: forwardedRef }) });
  }, "DialogContent")
), DialogContentModal = /* @__PURE__ */ React24.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), contentRef = React24.useRef(null), composedRefs = useComposedRefs(forwardedRef, context.contentRef, contentRef);
    return React24.useEffect(() => {
      let content = contentRef.current;
      if (content) return hideOthers(content);
    }, []), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), DialogContentNonModal = /* @__PURE__ */ React24.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let context = useDialogContext(CONTENT_NAME, props.__scopeDialog), hasInteractedOutsideRef = React24.useRef(!1), hasPointerDownOutsideRef = React24.useRef(!1);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), DialogContentImpl = /* @__PURE__ */ React24.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, trapFocus, onOpenAutoFocus, onCloseAutoFocus, ...contentProps } = props, context = useDialogContext(CONTENT_NAME, __scopeDialog);
    return useFocusGuards(), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_jsx_runtime6.Fragment, { children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      FocusScope,
      {
        asChild: !0,
        loop: !0,
        trapped: trapFocus,
        onMountAutoFocus: onOpenAutoFocus,
        onUnmountAutoFocus: onCloseAutoFocus,
        children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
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
), TITLE_NAME = "DialogTitle", DialogTitle = /* @__PURE__ */ React24.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...titleProps } = props, context = useDialogContext(TITLE_NAME, __scopeDialog), { setTitleCount } = context;
    return useLayoutEffect2(() => (setTitleCount((count3) => count3 + 1), () => setTitleCount((count3) => count3 - 1)), [setTitleCount]), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Primitive.h2, { id: context.titleId, ...titleProps, ref: forwardedRef });
  }, "DialogTitle")
), DESCRIPTION_NAME = "DialogDescription", DialogDescription = /* @__PURE__ */ React24.forwardRef(
  // blank line to reduce diff noise
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...descriptionProps } = props, context = useDialogContext(DESCRIPTION_NAME, __scopeDialog), { setDescriptionCount } = context;
    return useLayoutEffect2(() => (setDescriptionCount((count3) => count3 + 1), () => setDescriptionCount((count3) => count3 - 1)), [setDescriptionCount]), /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Primitive.p, { id: context.descriptionId, ...descriptionProps, ref: forwardedRef });
  }, "DialogDescription")
), CLOSE_NAME = "DialogClose", DialogClose = /* @__PURE__ */ React24.forwardRef(
  /* @__PURE__ */ __name15(function(props, forwardedRef) {
    let { __scopeDialog, ...closeProps } = props, context = useDialogContext(CLOSE_NAME, __scopeDialog);
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      Primitive.button,
      {
        type: "button",
        ...closeProps,
        ref: forwardedRef,
        onClick: composeEventHandlers(props.onClick, () => context.onOpenChange(!1))
      }
    );
  }, "DialogClose")
), WarningProvider = /* @__PURE__ */ __name15((props) => props.children, "WarningProvider");
function getState(open) {
  return open ? "open" : "closed";
}
__name15(getState, "getState");

// packages/dsh-agent-desktop/dsh/client.source.js
var inject = ["slots", "connection"], h = import_react2.default.createElement, permissions = [
  { kind: "accessibility", title: "\u8F85\u52A9\u529F\u80FD", purpose: "\u8BFB\u53D6\u548C\u64CD\u4F5C\u5E94\u7528\u66B4\u9732\u7684\u65E0\u969C\u788D\u63A7\u4EF6\u3002" },
  { kind: "screen_recording", title: "\u5C4F\u5E55\u5F55\u5236", purpose: "\u622A\u53D6\u6388\u6743\u5E94\u7528\u7A97\u53E3\uFF0C\u4EA4\u7ED9 DSH \u5DF2\u914D\u7F6E\u7684\u89C6\u89C9\u6A21\u578B\u5206\u6790\u3002" }
], CSS2 = "\n.dsh-agent-desktop-permissions{color:var(--dsw-alias-label-primary);font:13px/1.5 var(--dsw-font-family,system-ui)}\n.dsh-agent-desktop-permissions p{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:1.5}\n.dsh-agent-desktop-permission-row{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:44px;padding:8px 0;border-top:1px solid color-mix(in srgb,var(--dsw-alias-border-l1,rgba(127,127,127,.22)) 72%,transparent)}\n.dsh-agent-desktop-permission-row strong{display:block;font-size:13px;font-weight:500}.dsh-agent-desktop-permission-row p{margin-top:2px}\n.dsh-agent-desktop-permissions [role=alert]{color:var(--dsw-alias-state-error-primary,#c44)}\n.dsh-agent-desktop-permission-dialog h2{margin:0 0 10px;font-size:16px;font-weight:600}.dsh-agent-desktop-permission-dialog p{margin:6px 0}\n.dsh-agent-desktop-dialog-button{height:32px;font:inherit;font-size:13px;font-weight:500;color:inherit;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.32));border-radius:var(--sdsh-radius-action,var(--dsw-radius-sm,8px));background:none;padding:0 24px;cursor:pointer;flex:none;transition:background-color 150ms,box-shadow 80ms cubic-bezier(.16,1,.3,1)}.dsh-agent-desktop-dialog-button:active:not(:disabled){box-shadow:inset 0 0 0 1px var(--dsw-alias-bg-layer-2,#fff)}\n.dsh-agent-desktop-dialog-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.dsh-agent-desktop-dialog-button:disabled{opacity:.4;cursor:default}.dsh-agent-desktop-dialog-button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#3b76f6);outline-offset:2px}\n.dsh-agent-desktop-dialog-button[data-variant=primary]{border-color:transparent;background:var(--sdsh-primary-fill,var(--dsw-alias-button-primary-fill));color:var(--sdsh-on-primary,var(--dsw-alias-label-primary-inverted))}.dsh-agent-desktop-dialog-button[data-variant=primary]:hover:not(:disabled){background:var(--sdsh-primary-hover,var(--dsw-alias-button-primary-hover))}\n.dsh-agent-desktop-permission-footer{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}\n.dsh-agent-desktop-permission-backdrop{position:fixed;inset:0;background:var(--sdsh-scrim,var(--dsw-alias-bg-mask-1,rgba(0,0,0,.4)));-webkit-backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));backdrop-filter:var(--sdsh-scrim-filter,var(--dsw-mask-blur,none));z-index:2147483100;animation:dsh-agent-desktop-fade 250ms cubic-bezier(.16,1,.3,1)}\n.dsh-agent-desktop-permission-dialog{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483101;width:min(500px,calc(100vw - 40px));max-height:calc(100vh - 40px);overflow:auto;box-sizing:border-box;padding:20px;border:1px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));border-radius:12px;background:var(--dsw-alias-bg-layer-1,#fff);box-shadow:var(--sdsh-float-shadow,var(--dsw-elevation-prominent,0 12px 32px rgba(0,0,0,.18)));animation:dsh-agent-desktop-pop 250ms cubic-bezier(.16,1,.3,1)}\n@keyframes dsh-agent-desktop-fade{from{opacity:0}}@keyframes dsh-agent-desktop-pop{from{opacity:0;transform:translate(-50%,-50%) translateY(8px) scale(.96)}}\n@media (prefers-reduced-motion:reduce){.dsh-agent-desktop-permission-backdrop,.dsh-agent-desktop-permission-dialog{animation:none}.dsh-agent-desktop-dialog-button{transition:none}}\n", DesktopPermissionRemote = class {
  constructor(rpc) {
    this.rpc = rpc, this.listeners = /* @__PURE__ */ new Set(), this.disposed = !1, this.polling = !1, this.state = { supported: !0, visible: !1, permissions: null, required: [], busy: !1, error: "" };
  }
  subscribe = (listener) => (this.listeners.add(listener), () => this.listeners.delete(listener));
  snapshot = () => this.state;
  update(patch) {
    if (this.disposed) return;
    let state = { ...this.state, ...patch };
    if (JSON.stringify(state) !== JSON.stringify(this.state)) {
      this.state = state;
      for (let listener of this.listeners) listener();
    }
  }
  async poll() {
    if (!(this.disposed || this.polling || this.state.busy)) {
      this.polling = !0;
      try {
        let state = await this.rpc("state", {});
        this.update({ ...state, error: state.error || this.state.error });
      } catch {
      } finally {
        this.polling = !1;
      }
    }
  }
  async perform(endpoint, payload = {}) {
    if (!(this.disposed || this.state.busy)) {
      this.update({ busy: !0, error: "" });
      try {
        this.update(await this.rpc(endpoint, payload));
      } catch (error) {
        this.update({ error: error.message });
      } finally {
        this.update({ busy: !1 });
      }
    }
  }
  dispose() {
    this.disposed = !0, this.listeners.clear();
  }
};
function DialogButton({ variant, ...props }) {
  return h("button", { type: "button", ...props, className: "dsh-agent-desktop-dialog-button", "data-variant": variant });
}
function PermissionRows({ client, state, Button = DialogButton, onlyRequired = !1 }) {
  if (!state.supported) return h("p", null, "\u5E94\u7528\u63A7\u5236\u6743\u9650\u4EC5\u9002\u7528\u4E8E macOS \u5BBF\u4E3B\u3002");
  let rows = permissions.filter((row) => !onlyRequired || state.required.includes(row.kind)), granted = state.permissions && rows.every((row) => state.permissions[row.kind]);
  return h(
    "div",
    { className: "dsh-agent-desktop-permissions" },
    h("p", null, granted ? "\u201C".concat(state.host || "\u5B9E\u9645\u542F\u52A8 DSH \u7684\u5BBF\u4E3B", "\u201D\u7684\u6743\u9650\u5DF2\u6838\u9A8C\u3002") : "\u8BF7\u5728\u7CFB\u7EDF\u8BBE\u7F6E\u4E2D\u6388\u6743\u201C".concat(state.host || "\u5B9E\u9645\u542F\u52A8 DSH \u7684\u5BBF\u4E3B", "\u201D\u3002")),
    !granted && h("p", null, state.host === "DeepSeek Harness" ? "\u82E5\u5217\u8868\u4E2D\u6CA1\u6709\u8BE5\u5E94\u7528\uFF0C\u70B9\u51FB +\uFF0C\u5728\u201C\u5E94\u7528\u7A0B\u5E8F\u201D\u4E2D\u9009\u62E9 DeepSeek Harness.app\u3002" : "\u82E5\u5217\u8868\u4E2D\u6CA1\u6709\u8BE5\u5BBF\u4E3B\uFF0C\u70B9\u51FB + \u6DFB\u52A0\u5B9E\u9645\u542F\u52A8 DSH \u7684\u7EC8\u7AEF\u6216\u5BBF\u4E3B\u5E94\u7528\u3002"),
    !granted && h("p", null, "\u82E5\u7CFB\u7EDF\u5355\u72EC\u5217\u51FA agent-desktop\uFF0C\u4E5F\u4E3A\u8BE5\u7A0B\u5E8F\u5F00\u542F\u8F85\u52A9\u529F\u80FD\u6743\u9650\u3002"),
    rows.map((row) => h(
      "div",
      { key: row.kind, className: "dsh-agent-desktop-permission-row" },
      h("div", null, h("strong", null, row.title), h("p", null, row.purpose)),
      h(Button, {
        disabled: state.busy || state.requesting || state.permissions?.[row.kind] === !0,
        onClick: () => client.perform("request", { kind: row.kind })
      }, state.permissions?.[row.kind] ? "\u5DF2\u6388\u6743" : "\u524D\u5F80\u6388\u6743")
    )),
    h("p", null, granted ? "\u6240\u9700\u6743\u9650\u5DF2\u5F00\u542F\uFF0C\u53EF\u4F7F\u7528\u5E94\u7528\u63A7\u5236\u3002" : "\u6309\u7CFB\u7EDF\u63D0\u793A\u5F00\u542F\u6743\u9650\uFF1B\u5982\u9700\u91CD\u65B0\u6253\u5F00\u5BBF\u4E3B\uFF0C\u91CD\u542F\u540E\u518D\u68C0\u67E5\u3002" + (onlyRequired ? "\u539F\u64CD\u4F5C\u672A\u6267\u884C\uFF0C\u8BF7\u6388\u6743\u540E\u91CD\u65B0\u53D1\u8D77\u3002" : "\u88AB\u963B\u6B62\u7684\u5E94\u7528\u64CD\u4F5C\u9700\u5728\u6388\u6743\u540E\u91CD\u65B0\u53D1\u8D77\u3002")),
    state.error && h("p", { role: "alert" }, state.error)
  );
}
function apply(ctx) {
  let lifetime = new AbortController(), rpc = async (endpoint, payload) => {
    let signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(endpoint === "request" ? 125e3 : 2e4)]), result = await ctx.connection.rpc.call("/dsh-agent-desktop-permissions", endpoint, payload, signal);
    if (!result.ok) throw Error(result.error?.message || "\u65E0\u6CD5\u8FDE\u63A5\u5E94\u7528\u63A7\u5236\u6743\u9650\u670D\u52A1");
    return result.value;
  }, client = new DesktopPermissionRemote(rpc);
  function Overlay() {
    let state = (0, import_react2.useSyncExternalStore)(client.subscribe, client.snapshot), pending = state.control?.pending?.[0];
    return pending && !state.visible ? h(
      dist_exports.Root,
      { open: !0, onOpenChange: (open) => {
        open || client.perform("control/deny", { id: pending.id });
      } },
      h(
        dist_exports.Portal,
        null,
        h(dist_exports.Overlay, { className: "dsh-agent-desktop-permission-backdrop" }),
        h(
          dist_exports.Content,
          { className: "dsh-agent-desktop-permissions dsh-agent-desktop-permission-dialog", onPointerDownOutside: (event) => event.preventDefault() },
          h(dist_exports.Title, null, "\u5141\u8BB8\u672C\u4F1A\u8BDD\u64CD\u4F5C\u201C".concat(pending.app, "\u201D\uFF1F")),
          h(dist_exports.Description, null, pending.purpose),
          h("p", null, "\u76EE\u6807\u7A97\u53E3\uFF1A".concat(pending.title || pending.app)),
          pending.capabilities.includes("input") && h("p", null, "\u5141\u8BB8\u524D\u53F0\u952E\u9F20\u70B9\u51FB\u3001\u8F93\u5165\u3001\u6309\u952E\u53CA\u62D6\u52A8\u3002\u64CD\u4F5C\u4F1A\u6FC0\u6D3B\u76EE\u6807\u5E94\u7528\uFF0C\u8BF7\u907F\u514D\u540C\u65F6\u64CD\u4F5C\u8BE5\u7A97\u53E3\u3002"),
          pending.capabilities.includes("capture") && h("p", null, "\u5141\u8BB8\u622A\u53D6\u7A97\u53E3\u5E76\u53D1\u9001\u7ED9 DSH \u6A21\u578B ".concat(pending.provider?.provider, "/").concat(pending.provider?.model, "\u3002\u622A\u56FE\u4FDD\u5B58\u4E3A DSH \u9644\u4EF6\uFF0C\u4E0D\u5199\u5165\u4E3B\u4F1A\u8BDD\u6D88\u606F\u3002")),
          h("p", null, "\u6388\u6743\u4EC5\u4F9B\u53D1\u8D77\u8BF7\u6C42\u7684\u4F1A\u8BDD\u4F7F\u7528\uFF0C15 \u5206\u949F\u540E\u7ED3\u675F\uFF0C\u53EF\u5728 HiEva \u8BBE\u7F6E\u7684\u201C\u684C\u9762\u63A7\u5236\u201D\u4E2D\u968F\u65F6\u64A4\u9500\u3002"),
          state.error && h("p", { role: "alert" }, state.error),
          h(
            "div",
            { className: "dsh-agent-desktop-permission-footer" },
            h(DialogButton, { disabled: state.busy, onClick: () => client.perform("control/deny", { id: pending.id }) }, "\u62D2\u7EDD"),
            h(DialogButton, { variant: "primary", disabled: state.busy, onClick: () => client.perform("control/approve", { id: pending.id }) }, "\u5141\u8BB8\u672C\u6B21\u4EFB\u52A1")
          )
        )
      )
    ) : h(
      dist_exports.Root,
      { open: state.visible, onOpenChange: (open) => {
        open || client.perform("dismiss");
      } },
      h(
        dist_exports.Portal,
        null,
        h(dist_exports.Overlay, { className: "dsh-agent-desktop-permission-backdrop" }),
        h(
          dist_exports.Content,
          { className: "dsh-agent-desktop-permissions dsh-agent-desktop-permission-dialog", onPointerDownOutside: (event) => event.preventDefault() },
          h(dist_exports.Title, null, "\u5E94\u7528\u63A7\u5236\u9700\u8981\u7CFB\u7EDF\u6388\u6743"),
          h(dist_exports.Description, null, "\u5206\u522B\u5F00\u542F\u5F53\u524D\u64CD\u4F5C\u9700\u8981\u7684\u7CFB\u7EDF\u6743\u9650\uFF0C\u518D\u91CD\u65B0\u68C0\u67E5\u3002"),
          h(PermissionRows, { client, state, onlyRequired: !0 }),
          h(
            "div",
            { className: "dsh-agent-desktop-permission-footer" },
            h(dist_exports.Close, { asChild: !0 }, h(DialogButton, { disabled: state.busy }, "\u7A0D\u540E")),
            h(DialogButton, { variant: "primary", disabled: state.busy, onClick: () => client.perform("check") }, state.busy ? "\u5904\u7406\u4E2D\u2026" : "\u91CD\u65B0\u68C0\u67E5")
          )
        )
      )
    );
  }
  function PermissionPanel({ ui }) {
    let state = (0, import_react2.useSyncExternalStore)(client.subscribe, client.snapshot);
    (0, import_react2.useEffect)(() => {
      client.perform("check");
    }, []);
    let grants = state.control?.grants ?? [], host = state.host || "\u5B9E\u9645\u542F\u52A8 DSH \u7684\u5BBF\u4E3B", granted = state.permissions && permissions.every((row) => state.permissions[row.kind]), guide = ["\u5728\u7CFB\u7EDF\u8BBE\u7F6E\u4E2D\u4E3A\u201C".concat(host, "\u201D\u5F00\u542F\u4E0B\u5217\u6743\u9650\u3002"), state.host === "DeepSeek Harness" ? "\u5217\u8868\u4E2D\u6CA1\u6709\u8BE5\u5E94\u7528\u65F6\uFF0C\u70B9\u51FB + \u9009\u62E9 DeepSeek Harness.app\u3002" : "\u5217\u8868\u4E2D\u6CA1\u6709\u8BE5\u5BBF\u4E3B\u65F6\uFF0C\u70B9\u51FB + \u6DFB\u52A0\u5B9E\u9645\u542F\u52A8 DSH \u7684\u7EC8\u7AEF\u6216\u5BBF\u4E3B\u5E94\u7528\u3002", "\u7CFB\u7EDF\u5355\u72EC\u5217\u51FA agent-desktop \u65F6\uFF0C\u4E5F\u4E3A\u5B83\u5F00\u542F\u8F85\u52A9\u529F\u80FD\u3002", "\u91CD\u65B0\u6253\u5F00\u5BBF\u4E3B\u540E\u518D\u68C0\u67E5\uFF1B\u88AB\u963B\u6B62\u7684\u5E94\u7528\u64CD\u4F5C\u9700\u5728\u6388\u6743\u540E\u91CD\u65B0\u53D1\u8D77\u3002"].join("\n");
    return h(
      import_react2.default.Fragment,
      null,
      h(
        ui.Section,
        { title: "\u7CFB\u7EDF\u6743\u9650" },
        state.supported ? h(
          import_react2.default.Fragment,
          null,
          h(
            ui.Row,
            { label: "\u6388\u6743\u72B6\u6001", help: guide, value: state.permissions ? granted ? "\u5DF2\u5F00\u542F" : "\u5F85\u6388\u6743" : "\u672A\u68C0\u67E5", tone: granted ? "ok" : state.permissions ? "warn" : void 0 },
            h(ui.Button, { disabled: state.busy, onClick: () => client.perform("check") }, state.busy ? "\u68C0\u67E5\u4E2D\u2026" : "\u91CD\u65B0\u68C0\u67E5")
          ),
          permissions.map((row) => h(
            ui.Row,
            { key: row.kind, label: row.title, help: row.purpose, value: state.permissions?.[row.kind] ? "\u5DF2\u6388\u6743" : void 0, tone: "ok" },
            !state.permissions?.[row.kind] && h(ui.Button, { disabled: state.busy || state.requesting, onClick: () => client.perform("request", { kind: row.kind }) }, "\u524D\u5F80\u6388\u6743")
          ))
        ) : h(ui.Row, { label: "\u5E94\u7528\u63A7\u5236", value: "\u4EC5\u652F\u6301 macOS \u5BBF\u4E3B" })
      ),
      h(
        ui.Section,
        { title: "\u4F1A\u8BDD\u6388\u6743", help: "\u6388\u6743\u4EC5\u4F9B\u53D1\u8D77\u8BF7\u6C42\u7684\u4F1A\u8BDD\u4F7F\u7528\uFF0C15 \u5206\u949F\u540E\u81EA\u52A8\u7ED3\u675F\uFF0C\u53EF\u968F\u65F6\u64A4\u9500\u3002" },
        grants.length === 0 ? h(ui.Row, { label: "\u5F53\u524D\u6388\u6743", value: "\u65E0" }) : grants.map((grant) => h(ui.Row, {
          key: grant.id,
          label: grant.app,
          help: "".concat(grant.purpose, "\n").concat(grant.capabilities.map((kind) => kind === "input" ? "\u524D\u53F0\u952E\u9F20" : "\u7A97\u53E3\u622A\u56FE\u5206\u6790").join("\u3001")),
          value: "\u81F3 ".concat(new Date(grant.expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))
        }, h(ui.Button, { disabled: state.busy, onClick: () => client.perform("control/revoke", { id: grant.id }) }, "\u64A4\u9500")))
      ),
      state.error && h("p", { className: "dsh-agent-desktop-permissions", role: "alert" }, state.error)
    );
  }
  ctx.slots.inject("shell.overlay", function* () {
    yield ctx.slots.register({ name: "shell.overlay", id: "dsh-agent-desktop-permissions", order: 1100 }, Overlay);
  }), ctx.slots.inject("dsh-plugins.panel", function* () {
    yield ctx.slots.register({ name: "dsh-plugins.panel", key: "agent-desktop" }, PermissionPanel);
  }), ctx.effect(() => {
    let style = document.createElement("style");
    style.textContent = CSS2, document.head.appendChild(style), client.poll();
    let timer = setInterval(() => client.poll(), 1e3);
    return () => {
      clearInterval(timer), lifetime.abort(), client.dispose(), style.remove();
    };
  });
}

    })(module, exports, require)
    return module.exports
  },
})
