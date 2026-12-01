import { newId } from '@ims/shared';
import type { AssessmentQuestion } from '../../db/schema';
import type { PORTAL_TOPICS } from './legacyImport';

export type PortalTopic = (typeof PORTAL_TOPICS)[number];

interface SeedQuestion {
  text: string;
  marks: number;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
}

function buildQuestions(items: SeedQuestion[]): AssessmentQuestion[] {
  return items.map((q) => {
    const options = q.options.map((text) => ({ id: newId(), text }));
    return {
      id: newId(),
      text: q.text,
      marks: q.marks,
      options,
      correctOptionId: options[q.correctIndex]!.id,
    };
  });
}

const RAW_BANK: Record<PortalTopic, SeedQuestion[]> = {
  HTML: [
    {
      marks: 2,
      text: 'In CSS, the __________ pseudo-class is used to select elements that do not match a specific selector.',
      options: [':not()', ':exclude()', ':except()', ':without()'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'In HTML, the <link> element uses the attribute __________ to preload critical resources.',
      options: ['rel="preload"', 'rel="prefetch-all"', 'async="preload"', 'defer="critical"'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'For a responsive CSS navbar (logo left, menu centered, search right, collapsing below 768px with zero JavaScript), which technique toggles the menu cleanly without JS?',
      options: [
        'A hidden `<input type="checkbox">` paired with `<label for="...">Menu</label>` and CSS sibling (`:checked ~ .menu`) inside `@media (max-width: 767px)`',
        'A `<meta http-equiv="collapse">` tag in `<head>`',
        'Inline `onclick="toggle()"` without `<script>`',
        'CSS `overflow: auto` on `<body>`',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'CSS Variables Cascade: parent defines `--theme-color: blue;` and child overrides `--theme-color: red; color: var(--theme-color);`. What color is rendered by the child?',
      options: [
        'red — custom properties follow the CSS cascade and `var(--theme-color)` resolves to the closest inherited/local value',
        'blue — custom properties on an ancestor are immutable',
        'black — duplicate custom property names invalidate the declaration',
        'transparent',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Overlapping Grid Header: how should HTML & CSS overlap two elements inside a CSS Grid header without breaking layout flow?',
      options: [
        'Use `display: grid` with `grid-template-areas` or `grid-template-columns` and place both items on the same grid cell/area with `z-index`',
        'Use `float: left` on both header items inside a flexbox',
        'Wrap both elements in `<marquee>` with `display: inline`',
        'Grid items cannot overlap unless `table-layout: fixed` is set',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot & fix the CSS variable media query error:\n`@media (max-width: 600px) {\n  --font-size: 14px;\n}`',
      options: [
        'Wrap `--font-size: 14px;` inside a selector such as `:root`: `@media (max-width: 600px) { :root { --font-size: 14px; } }`',
        'Move `@media` inside `:root { ... }`',
        'Rename `--font-size` to `$font-size`',
        'No error — declarations are valid directly inside `@media` without a selector',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot & fix the semantic/accessibility error:\n`<section role="banner"><nav aria-label="primary navigation"></nav></section>`',
      options: [
        'Use the native landmark `<header>` (which implicitly carries `banner` at top level) instead of `<section role="banner">`, and add visible links inside `<nav>`',
        'Change `<nav>` to `<div role="section">`',
        'Remove `aria-label` from `<nav>` because `<nav>` forbids labels',
        'Replace `<section>` with `<marquee>`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Review the `<link>` tag below:\n`<link rel="stylesheet" href="style.css" media="(min-width: 768px) and (max-width: 1024px)">`\nWhen does the browser apply `style.css`?',
      options: [
        'Only when the viewport width is between 768px and 1024px inclusive (e.g., tablet range); otherwise it loads non-render-blocking',
        'Always on mobile screens under 600px',
        'Never — parentheses around `min-width` make `media` invalid',
        'Only when printing the page',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Fix the responsive grid column definition so cards grow fluidly to fill extra space instead of leaving an empty gap:\n`.container {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, 200px);\n}`',
      options: [
        'Use `grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));`',
        'Use `grid-template-columns: repeat(auto-fill, 100%);`',
        'Replace `display: grid` with `display: inline`',
        'Use `grid-template-rows: 200px;`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Explain the stacking context issue in:\n`.card {\n  position: relative;\n  z-index: 9999;\n  transform: scale(1);\n}`',
      options: [
        '`transform: scale(1)` creates a new stacking context, trapping `z-index: 9999` inside `.card` relative to outer siblings; move `z-index` to an untransformed ancestor or remove `transform`',
        '`transform` forces `position: static` automatically',
        '`z-index: 9999` exceeds CSS limits (max is 999)',
        '`scale(1)` hides the element offscreen',
      ],
      correctIndex: 0,
    },
  ],
  CSS: [
    {
      marks: 2,
      text: 'In CSS, which pseudo-class selects elements that do NOT match a specific selector?',
      options: [':not()', ':exclude()', ':except()', ':without()'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'Which CSS property/value makes `width` and `height` include padding and border instead of adding them outside?',
      options: ['box-sizing: border-box', 'box-sizing: content-box', 'layout-mode: inner', 'overflow: contain'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'CSS Variables Cascade: parent defines `--theme-color: blue;` and child sets `--theme-color: red; color: var(--theme-color);`. What colour does the child display?',
      options: ['red (custom properties cascade down and resolve to the nearest rule)', 'blue (parent custom properties cannot be overridden)', 'initial black', 'transparent'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'How do you center items both horizontally and vertically inside a container using Flexbox?',
      options: [
        'display: flex; justify-content: center; align-items: center;',
        'display: flex; float: center; vertical-align: middle;',
        'display: block; align-content: center;',
        'position: relative; margin: center;',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Overlapping Grid Header: how can two elements occupy the exact same row/column in CSS Grid?',
      options: [
        'Assign both items the same `grid-area` (or `grid-column: 1; grid-row: 1;`) and control layering with `z-index`',
        'Set `display: table-cell` on both elements',
        'Set `flex-direction: overlay`',
        'Only possible with `margin-left: -100%`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Fix the CSS custom property media query:\n`@media (max-width: 600px) {\n  --font-size: 14px;\n}`',
      options: [
        '`@media (max-width: 600px) { :root { --font-size: 14px; } }`',
        '`:root @media (max-width: 600px) { --font-size: 14px; }`',
        '`@media (max-width: 600px) { var(--font-size): 14px; }`',
        '`@responsive 600px { --font-size: 14px; }`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Which CSS selector has the highest specificity?',
      options: ['#header .nav a', 'header nav ul li a', '.nav-link:hover', 'body main section a'],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'What unit scales relative to the root `<html>` font size rather than the parent element?',
      options: ['rem', 'em', '%', 'ch'],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Fix the CSS Grid layout so columns stay at least 200px wide and stretch to share extra horizontal space:\n`.container { display: grid; grid-template-columns: repeat(auto-fill, 200px); }`',
      options: [
        'grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));',
        'grid-template-columns: repeat(auto-fill, 200%);',
        'grid-template-columns: 200px auto;',
        'grid-auto-flow: dense 200px;',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Explain why `.card` below traps `z-index: 9999` inside its own stacking context:\n`.card { position: relative; z-index: 9999; transform: scale(1); }`',
      options: [
        'Any CSS `transform` other than `none` creates a new stacking context, scoping descendants inside `.card`',
        '`position: relative` disables `z-index` globally',
        '`z-index` works only on `position: fixed`',
        '`scale(1)` collapses the element height to 0',
      ],
      correctIndex: 0,
    },
  ],
  JavaScript: [
    {
      marks: 2,
      text: 'The __________ method in JavaScript returns a new array with all elements that pass the test implemented by the provided function.',
      options: ['Array.prototype.filter()', 'Array.prototype.forEach()', 'Array.prototype.map()', 'Array.prototype.splice()'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'Which JavaScript API prevents existing object properties from being reassigned, reconfigured, or deleted (and blocks adding new properties)?',
      options: ['Object.freeze(obj)', 'Object.assign({}, obj)', 'const ref = obj', 'JSON.parse(JSON.stringify(obj))'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'When writing an `async/await` function that fetches `/api/users` and handles errors gracefully, why must you check `if (!res.ok)` inside `try`?',
      options: [
        'Because `fetch()` only rejects on network failures, NOT on HTTP 404 or 500 responses',
        'Because `res.json()` automatically throws before headers arrive',
        'Because `try/catch` ignores async errors without `res.ok`',
        'Because `fetch()` returns `undefined` on 4xx status codes',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Given:\n`const obj = { a: 10, b: { c: 20 } };\nconst clone = { ...obj };\nclone.b.c = 50;`\nWhat is `obj.b.c` and how do you create a true deep copy?',
      options: [
        '`obj.b.c` becomes `50` because spread (`...`) is a shallow copy; use `structuredClone(obj)` for a deep copy',
        '`obj.b.c` stays `20`; use `Object.assign({}, obj)` for a deep copy',
        '`obj.b.c` becomes `undefined`; use `[...obj]`',
        'Throws a `TypeError` because `obj` is declared with `const`',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which JavaScript one-liner cleanly removes duplicate objects from `arr` based on each item’s `id` property?',
      options: [
        '[...new Map(arr.map((item) => [item.id, item])).values()]',
        'arr.sort((a, b) => a.id - b.id)',
        'Array.from(new Set(arr))',
        'Object.keys(arr).filter(Boolean)',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Identify the error and how to fix it:\n`let a = 10;\nconsole.log(a);\nlet a = 20;`',
      options: [
        'SyntaxError: `Identifier "a" has already been declared` because `let` cannot be redeclared in the same scope; assign `a = 20;` instead of `let a = 20;`',
        'Logs `10` then `20` with no error',
        'ReferenceError because `console.log(a)` triggers TDZ after line 1',
        'Fix by changing `let` to `const a = 10; const a = 20;`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Find the logical bug and fix it to print `0`, `1`, `2` properly:\n`for (var i = 0; i < 3; i++) {\n  setTimeout(() => console.log(i), 1000);\n}`',
      options: [
        'It prints `3, 3, 3` because `var` is function-scoped and shared by all callbacks; replace `var i` with block-scoped `let i`',
        'It prints `0, 1, 2` already without changes',
        'It throws a SyntaxError on arrow function inside `for`',
        'Change `1000` to `0` so `var i` prints `0, 1, 2`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Explain the issue and correct it:\n`Promise.resolve(1).then(console.log("done"));`',
      options: [
        '`console.log("done")` executes immediately during `.then(...)` argument evaluation and passes `undefined` instead of a function; wrap it as `.then(() => console.log("done"))`',
        '`Promise.resolve(1)` only accepts strings, not numbers',
        '`.then()` runs only after `.catch()`',
        'Replace `.then` with `.finally("done")`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Why doesn’t this throw an error in non-strict mode?\n`const obj = Object.freeze({ x: 1 });\nobj.x = 2;\nconsole.log(obj.x);`',
      options: [
        'In sloppy (non-strict) mode, writing to a frozen/non-writable property fails silently (logging `1`), whereas strict mode throws a `TypeError`',
        'Because `Object.freeze` only freezes nested objects, not top-level properties',
        'Because `const` only applies to arrays',
        'Because `obj.x` successfully changes to `2` in non-strict mode',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Explain what gets logged in strict vs non-strict mode:\n`function test() {\n  console.log(this);\n}\ntest.call(null);`',
      options: [
        'In non-strict mode `null` is boxed to the global object (`window` / `globalThis`); in strict mode `this` remains `null`',
        'Both modes log `undefined`',
        'Strict mode logs `window`; non-strict mode throws a `TypeError`',
        'Both modes log `test` function source',
      ],
      correctIndex: 0,
    },
  ],
  Python: [
    {
      marks: 2,
      text: 'The `@property` decorator in Python is used to create __________ (managed getter/setter) attributes on a class.',
      options: [
        'managed descriptor/getter (read-only by default, with optional `@prop.setter`)',
        'static global constants',
        'multithreaded coroutines',
        'private C-extension structs',
      ],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'The `with` statement in Python automatically handles __________ management using `__enter__` and `__exit__`.',
      options: ['resource / context', 'package version', 'DNS cache', 'thread GIL'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'When implementing a Python decorator `@log_time` to measure execution time of any function, why apply `@functools.wraps(func)` to the inner wrapper?',
      options: [
        'To preserve the original function’s `__name__`, `__doc__`, and signature metadata',
        'To prevent the decorated function from raising exceptions',
        'To cache every return value automatically',
        'To run the function asynchronously in `asyncio`',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'In a custom Python context manager class (`__enter__` / `__exit__`), what happens if `__exit__(self, exc_type, exc_val, exc_tb)` returns `False` (or `None`) when an exception occurred inside the `with` block?',
      options: [
        'Cleanup runs and the exception continues to propagate out of the `with` block',
        'The exception is silently swallowed',
        'Python retries the `with` block once',
        'A `SyntaxError` is raised',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'In a Python Fibonacci generator `def fib(n):`, which statement produces values lazily one by one without storing the entire sequence in a list?',
      options: ['`yield a` inside the loop', '`return a` on the first iteration', '`raise StopIteration(a)`', '`print(a)`'],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in this Python function:\n`def add(a, b=0, c):\n    return a + b + c`',
      options: [
        'SyntaxError: non-default argument `c` follows default argument `b=0`; reorder parameters to `(a, c, b=0)` or give `c` a default value',
        'Runtime ZeroDivisionError when `b=0`',
        'TypeError because Python allows at most two parameters',
        'IndentationError on `return`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in:\n`x = (1, 2, 3)\nx[0] = 5`',
      options: [
        'TypeError: `"tuple" object does not support item assignment` because tuples are immutable (use a list `[1, 2, 3]` if mutation is needed)',
        'IndexError: index 0 out of range',
        'SyntaxError: missing semicolon',
        'No error — `x` becomes `(5, 2, 3)`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in:\n`for i in range(5)\n    print(i)`',
      options: [
        'SyntaxError: missing colon `:` at the end of `for i in range(5):`',
        'NameError: `range` is not defined in Python 3',
        'TypeError: `range(5)` is not iterable',
        'IndentationError on `for`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in:\n`def f():\n    print(x)\n    x = 5\nf()`',
      options: [
        'UnboundLocalError: assigning `x = 5` inside `f()` makes `x` a local variable across the whole function, so `print(x)` reads `x` before assignment',
        'SyntaxError: variable `x` cannot be integer',
        'Prints `5` because Python hoists assignments',
        'Prints `None` with no error',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in:\n`import math\nprint(math.pow(2))`',
      options: [
        'TypeError: `math.pow(x, y)` requires 2 arguments (base and exponent), got 1',
        'ModuleNotFoundError: `math` must be pip-installed',
        'Prints `4.0` automatically',
        'ValueError: `2` must be a float',
      ],
      correctIndex: 0,
    },
  ],
  React: [
    {
      marks: 2,
      text: '__________ is a higher-order component helper in React used to optimize performance by skipping re-renders when props are shallowly equal.',
      options: ['React.memo', 'React.lazy', 'useEffect', 'createPortal'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'The __________ hook returns a memoized version of a callback function that only changes if one of its dependencies has changed.',
      options: ['useCallback', 'useRef', 'useId', 'useReducer'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'When building a `ThemeSwitcher` component shared across an entire React app without prop-drilling, which combination manages and reads theme state cleanly?',
      options: [
        '`createContext` + Provider holding `useState`, consumed via `useContext` in child components',
        'Storing theme only in a local `let theme = "dark"` variable inside `App.jsx`',
        'Re-calling `createRoot(...).render()` on every button click',
        'Mutating `props.theme` directly inside children',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'In a React data visualization dashboard with expensive chart transformations on large datasets, what improves render performance without breaking correctness?',
      options: [
        'Wrap expensive derived data transformations in `useMemo` with exact dependencies and memoize heavy leaf charts with `React.memo`',
        'Call `setState` inside the component body on every render',
        'Use array index `key={i}` on dynamically filtered chart series',
        'Disable StrictMode in production builds manually',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'In a custom `useLocalStorage(key, initialValue)` hook, why read `localStorage.getItem(key)` inside `useState(() => ...)` instead of directly in `useState(JSON.parse(...))`?',
      options: [
        'The lazy initializer function runs once on mount rather than parsing `localStorage` on every re-render',
        'Because `useState` throws if passed an object directly',
        'Because `localStorage` is asynchronous in browsers',
        'To encrypt values automatically',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Identify and correct the React state issue:\n`const [items, setItems] = useState([]);\nitems.push("New");\nsetItems(items);`',
      options: [
        'Mutating `items` in place keeps the same array reference so React skips re-rendering; replace with `setItems((prev) => [...prev, "New"])`',
        'Use `items.pop()` before `setItems(items)`',
        'State arrays cannot hold strings',
        'Replace `useState([])` with `useMemo([])`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Identify and correct the Context usage issue:\n`const value = useContext(UserContext);\nreturn <div>{UserContext.name}</div>;`',
      options: [
        'Render `{value.name}` (the resolved context value) instead of `{UserContext.name}` (the Context object itself)',
        'Call `UserContext.useContext()` instead',
        'Pass `value` back into `useContext(value)`',
        'Context can only return numbers, not objects',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Identify and correct the `useEffect` issue:\n`useEffect(() => {\n  document.title = title;\n}, []);`',
      options: [
        'Missing dependency: `title` will stay stale after initial mount; pass `[title]` as the dependency array',
        'Remove `[]` and wrap `document.title` in `setTimeout`',
        '`useEffect` cannot modify `document.title`',
        'Move `useEffect` inside `return (...)` JSX',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Identify and correct the issue in:\n`useEffect(async () => {\n  const res = await fetch("/api/data");\n  setData(await res.json());\n}, []);`',
      options: [
        '`useEffect` callbacks must return `undefined` or a cleanup function, not a Promise; define and call an inner `async function load()` inside `useEffect` (with cleanup/abort)',
        '`await fetch` must be moved outside the component',
        '`useState()` requires `await` before `useState`',
        'No issue — `useEffect(async () => ...)` is the recommended pattern for cleanup',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Identify and correct the JSX syntax error:\n`return (\n  <>\n    <h1>Hello</h1>\n  </>\n  <p>World</p>\n);`',
      options: [
        'Adjacent JSX elements `<></>` and `<p>` have no single root parent; move `<p>World</p>` inside the Fragment `<><h1>Hello</h1><p>World</p></>`',
        'Replace `<>` with `<html-root>`',
        'JSX allows returning two elements separated by a newline',
        'Remove parentheses around `return`',
      ],
      correctIndex: 0,
    },
  ],
  SQL: [
    {
      marks: 2,
      text: 'The SQL keyword used to remove duplicate rows from a SELECT result set is __________.',
      options: ['DISTINCT', 'UNIQUE', 'DEDUPE', 'GROUPONLY'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'A subquery inside a `WHERE` clause that references columns from the outer query is known as a __________ subquery.',
      options: ['correlated', 'cartesian', 'materialized', 'recursive-only'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which query finds employees earning above the average salary in their own department?',
      options: [
        'SELECT * FROM employees e WHERE e.salary > (SELECT AVG(salary) FROM employees WHERE department_id = e.department_id);',
        'SELECT * FROM employees WHERE salary > AVG(salary);',
        'SELECT department_id, MAX(salary) FROM employees GROUP BY salary;',
        'SELECT * FROM employees ORDER BY salary LIMIT 1;',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which CTE + window function query finds the second-highest distinct salary from an `employees` table?',
      options: [
        'WITH ranked AS (SELECT salary, DENSE_RANK() OVER (ORDER BY salary DESC) AS r FROM employees) SELECT DISTINCT salary FROM ranked WHERE r = 2;',
        'SELECT salary FROM employees WHERE salary = MAX(salary) - 1;',
        'SELECT ROW_NUMBER() FROM employees LIMIT 2;',
        'SELECT salary FROM employees GROUP BY 2;',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'How do you pivot department names as columns showing employee counts in standard SQL (including PostgreSQL)?',
      options: [
        "SELECT SUM(CASE WHEN dept = 'Engineering' THEN 1 ELSE 0 END) AS engineering, SUM(CASE WHEN dept = 'Sales' THEN 1 ELSE 0 END) AS sales FROM employees;",
        'SELECT PIVOT(dept) FROM employees;',
        'SELECT dept FROM employees HAVING COUNT(*) > 0;',
        'SELECT JOIN COLUMNS(dept) FROM employees;',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Inspect this SQL query:\n`SELECT name, salary\nFROM employees;`\nWhich statement about it is accurate?',
      options: [
        'It is syntactically valid and returns `name` and `salary` for every row; in large tables, adding `WHERE`/`LIMIT` avoids full-table scans',
        'Syntax error: `SELECT` requires `WHERE`',
        'Syntax error: `name` is a reserved keyword that cannot be selected',
        'It returns only the single highest-paid employee',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Inspect this SQL statement:\n`DELETE FROM employees\nWHERE id = 101;`\nWhat happens when it runs?',
      options: [
        'It is valid SQL and deletes only row(s) matching `id = 101` (or throws a foreign-key error if child rows reference `101` without cascade)',
        'Syntax error: `DELETE` requires `*` (`DELETE * FROM employees`)',
        'It deletes the entire `employees` table regardless of `WHERE`',
        'It only soft-deletes the row unless `TRUNCATE` is specified',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in:\n`UPDATE employees\nSET salary = salary + 1000\nWHERE;`',
      options: [
        'Syntax error: `WHERE;` has an empty predicate; either provide a condition like `WHERE department = \'Tech\';` or remove `WHERE` if updating all rows',
        'Arithmetic `salary + 1000` is invalid inside `SET`',
        '`UPDATE` requires `FROM` before `SET`',
        'No error — empty `WHERE` updates zero rows safely',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the error in:\n`SELECT COUNT(*) AS employee_count\nFROM employees\nGROUP BY;`',
      options: [
        'Syntax error: `GROUP BY;` is missing a grouping expression/column; either specify `GROUP BY department_id;` or remove `GROUP BY` for a total count',
        '`COUNT(*)` cannot have an alias `AS employee_count`',
        '`GROUP BY` must come before `FROM`',
        'No error — empty `GROUP BY` returns one row per employee',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Inspect:\n`SELECT *\nFROM employees\nORDER BY salary DESC;`\nWhat is the best improvement for production API queries?',
      options: [
        'It is valid SQL, sorting highest salary first; replace `SELECT *` with explicit columns and add `LIMIT`/`OFFSET` (or keyset pagination) plus NULL handling (`NULLS LAST`)',
        'Syntax error: `ORDER BY` requires `GROUP BY`',
        '`DESC` sorts lowest salary first',
        '`ORDER BY` cannot reference a numeric column',
      ],
      correctIndex: 0,
    },
  ],
  Java: [
    {
      marks: 2,
      text: 'The `transient` keyword in Java indicates that a field should not be __________ during object serialization.',
      options: ['serialized / persisted', 'garbage collected', 'compiled into bytecode', 'read by getters'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'The `volatile` keyword in Java guarantees that writes made by one thread are __________ to other threads immediately.',
      options: ['visible (cross-thread memory visibility)', 'atomic for compound `count++` increments', 'locked with an exclusive monitor', 'stored on disk automatically'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which thread-safe Singleton pattern in Java gives lazy initialization WITHOUT putting `synchronized` on every `getInstance()` call?',
      options: [
        'Initialization-on-demand static inner holder class (Bill Pugh pattern) or `enum` singleton',
        'A plain unsynchronized `if (instance == null)` check with a non-volatile field',
        'Creating a fresh object inside `finalize()`',
        'Declaring `getInstance()` as `abstract`',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which Java Stream API pipeline finds the second-highest distinct salary from `List<Employee> list`?',
      options: [
        'list.stream().map(Employee::getSalary).distinct().sorted(Comparator.reverseOrder()).skip(1).findFirst()',
        'list.stream().filter(2).max()',
        'list.stream().limit(2).findAny()',
        'list.parallelStream().forEach(s -> s - 1)',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'What requirement must a Java interface satisfy to be a `@FunctionalInterface` usable with a lambda expression?',
      options: [
        'It must have exactly one abstract method (SAM), alongside any `default` or `static` methods',
        'It must extend `java.lang.Thread`',
        'It must contain zero methods',
        'All of its methods must return `void`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the compile-time error in:\n`class Test {\n  private int data;\n  public static void show() {\n    System.out.println(data);\n  }\n}`',
      options: [
        'Cannot make a static reference to non-static field `data` inside static method `show()`; make `data` static or access `data` via an instance (`new Test().data` / non-static `show()`)',
        'A `private` field cannot be printed with `println`',
        '`class Test` must be `abstract` to have `static` methods',
        'No error — `data` prints `0`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the runtime error in:\n`String s = null;\nif (s.equals("Hello")) {\n  System.out.println("Hi");\n}`',
      options: [
        'Throws `NullPointerException` because `.equals()` is invoked on `null`; write `if ("Hello".equals(s))` or check `s != null` first',
        'Prints `"Hi"` safely because `.equals()` returns `false` on `null`',
        'Compile-time error: `String` cannot be assigned `null`',
        'Throws `ClassCastException`',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the runtime error in:\n`List<String> list = new ArrayList<>();\nlist.add("Java");\nSystem.out.println(list.get(2));`',
      options: [
        'Throws `IndexOutOfBoundsException` because `list` has size 1 (only index `0` exists), not index `2`',
        'Prints `null` cleanly',
        'Compile-time error: diamond `<>` cannot infer `String`',
        'Prints `"Java"` because `ArrayList` pads missing indices',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the subtle bug in:\n`try {\n  int x = 10 / 0;\n} catch (Exception e) {\n  System.out.println("Error");\n} finally {\n  return;\n}`',
      options: [
        'Putting `return;` inside `finally` suppresses any uncaught exception or return value from `try`/`catch` (here `10/0` throws `ArithmeticException`, prints `"Error"`, and returns cleanly — avoid `return` in `finally`)',
        'Compile error: `catch (Exception e)` cannot catch division by zero',
        '`finally` never runs if an exception was caught',
        'Prints `"Error"` twice',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the OOP mistake in:\n`class A {\n  void display() {}\n}\nclass B extends A {\n  void display(int x) {}\n}`',
      options: [
        '`B.display(int x)` **overloads** `A.display()` rather than **overriding** it because the parameter lists differ; use matching `void display()` with `@Override` if overriding was intended',
        'Compile error: subclass `B` cannot declare another method named `display`',
        '`@Override` is mandatory in Java for compilation',
        '`display()` in `A` is deleted at runtime',
      ],
      correctIndex: 0,
    },
  ],
  Excel: [
    {
      marks: 2,
      text: 'Which Excel function combines text from multiple cells with an optional delimiter and can skip empty cells?',
      options: ['TEXTJOIN (or CONCAT)', 'COUNTIFS', 'VLOOKUP', 'SUBTOTAL'],
      correctIndex: 0,
    },
    {
      marks: 2,
      text: 'Which Excel function counts cells that satisfy MULTIPLE criteria across one or more ranges?',
      options: ['COUNTIFS', 'COUNTIF', 'COUNTA', 'DCOUNT-ALL'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which Excel formula extracts the domain name (everything after `@`) from an email address in cell `A2`?',
      options: [
        '=MID(A2, FIND("@", A2) + 1, LEN(A2))  (or =TEXTAFTER(A2, "@"))',
        '=LEFT(A2, FIND("@", A2))',
        '=TRIM(A2, "@")',
        '=VLOOKUP("@", A2, 2, FALSE)',
      ],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which Excel formula returns the 3rd largest numeric value in range `B2:B100`?',
      options: ['=LARGE(B2:B100, 3)', '=MAX(B2:B100, 3)', '=RANK(3, B2:B100)', '=TOP(B2:B100, 3)'],
      correctIndex: 0,
    },
    {
      marks: 5,
      text: 'Which Conditional Formatting rule formula highlights duplicate entries across `$A$2:$A$100`?',
      options: ['=COUNTIF($A$2:$A$100, A2) > 1', '=ISDUPLICATE(A2)', '=SUM($A$2:$A$100) = A2', '=MATCH(A2, A2, 1) > 1'],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the missing/incomplete piece in:\n`=IF(A1=B1, "Yes")`',
      options: [
        'The 3rd argument (`value_if_false`) is omitted, so Excel displays literal `FALSE` when `A1 <> B1`; add `, "No"` (e.g., `=IF(A1=B1, "Yes", "No")`)',
        'Syntax error — `=` cannot appear inside `IF()`',
        'Excel throws `#NAME?` whenever `IF` has 2 arguments',
        'Strings in `IF` must use single quotes',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Spot the bug in:\n`=VLOOKUP(A2, Table, ColumnIndex)`',
      options: [
        'Omitting the 4th argument (`range_lookup`) defaults to `TRUE` (approximate match), returning wrong matches on unsorted tables; pass `FALSE` (or `0`) for an exact match',
        '`VLOOKUP` supports only 2 arguments',
        '`A2` must always be a literal string',
        'Defaults to exact match already',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Inspect the Excel formula:\n`=AVERAGE(A1:A10, B1:B5)`\nHow does Excel evaluate it?',
      options: [
        'It is valid and computes the combined arithmetic mean across all numeric cells in both `A1:A10` and `B1:B5` (ignoring empty/text cells)',
        'Returns `#VALUE!` because `AVERAGE` takes only one range',
        'Averages the two averages separately (`(avgA + avgB) / 2`) even when counts differ',
        'Counts empty cells as `0` in the denominator',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'Inspect the Excel formula:\n`=COUNTIF(A1:A10, ">100")`\nWhat does it return?',
      options: [
        'It is valid and returns the count of cells in `A1:A10` whose numeric value is strictly greater than 100',
        'Syntax error — comparison operators must sit outside quotes',
        'Returns the sum of numbers greater than 100 (`SUMIF`)',
        'Returns `#VALUE!` unless `A1:A10` is sorted',
      ],
      correctIndex: 0,
    },
    {
      marks: 3,
      text: 'If cell `A1` holds `user@qaroo.in`, what is wrong with `=LEFT(A1, FIND("@", A1))` when extracting the username before `@`?',
      options: [
        'It includes `@` (`"user@"`) because `FIND("@", A1)` returns the position of `@`; subtract 1: `=LEFT(A1, FIND("@", A1) - 1)`',
        'It returns the domain name `"qaroo.in"` instead',
        'It returns `#VALUE!` because `FIND` is case-sensitive',
        '`LEFT` ignores the second argument on emails',
      ],
      correctIndex: 0,
    },
  ],
};

export function portalQuestionsFor(topic: PortalTopic): AssessmentQuestion[] {
  return buildQuestions(RAW_BANK[topic]);
}
