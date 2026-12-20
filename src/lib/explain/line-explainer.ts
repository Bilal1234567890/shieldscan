import type { ExplainedLine } from "@/lib/explain/types";

const MAX_LINES = 220;

interface LineLesson {
  explanation: string;
  example: string;
  analogy: string;
  webUse: string;
  purpose: string;
  whyExample: string;
}

function languageHint(filePath: string, code: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx") || lower.endsWith(".jsx")) return "React / JSX";
  if (lower.endsWith(".ts")) return "TypeScript";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "JavaScript";
  if (lower.endsWith(".py")) return "Python";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "HTML";
  if (lower.endsWith(".css") || lower.endsWith(".scss")) return "CSS";
  if (lower.endsWith(".json")) return "JSON";
  if (lower.endsWith(".sql")) return "SQL";
  if (code.includes("def ") || code.includes("import ")) return "Python-like";
  if (code.includes("function ") || code.includes("const ")) return "JavaScript-like";
  return "source code";
}

function lessonFor(raw: string, line: number, filePath: string): LineLesson {
  const code = raw.trim();

  if (!code) {
    return {
      explanation:
        "This is a blank line. The computer skips it. Developers leave empty lines so related steps stay visually grouped, the same way paragraphs separate ideas in an essay.",
      example: "A login file may keep the email check, a blank line, then the password check.",
      analogy:
        "Think of a blank line as the space between two paragraphs in a notebook. The space does not add a new instruction; it helps a reader see where one idea ends and the next begins.",
      webUse:
        "On a website project, blank lines separate imports, helper functions, and the main page component so the file is easier to scan.",
      purpose: "Blank lines improve readability for humans. They do not change what the program does.",
      whyExample:
        "If a student opens a 200-line file with no spacing, every line looks the same. One empty line after the imports makes the next section obvious.",
    };
  }

  if (code.startsWith("//") || code.startsWith("#") || code.startsWith("/*") || code.startsWith("*")) {
    const note = code.replace(/^(\/\/|#|\/\*|\*)\s?/, "");
    return {
      explanation: `This is a comment. The program ignores it. It is a note for people, and this note says: ${note || "(no extra text)"}.`,
      example: '// Check the user password before opening the dashboard',
      analogy:
        "A comment is like a sticky note on a recipe. The cook can read it, but the oven does not follow the sticky note as a cooking step.",
      webUse:
        "In a web app, comments explain why a form validates email, or why a button is hidden for guests.",
      purpose: "Comments help the next reader, including your future self, understand intent without changing behavior.",
      whyExample:
        "Without the sticky note, a student may see `if (!user)` and not know it means “block guests from the dashboard.”",
    };
  }

  if (/^import\s+/.test(code) || /^from\s+\S+\s+import\s+/.test(code)) {
    return {
      explanation:
        "This line imports code from another file or library. Instead of rewriting the same tools here, the file borrows them and uses their names below.",
      example: 'import { useState } from "react";',
      analogy:
        "Importing is like taking a labeled toolbox from the workshop shelf. You did not build the hammer yourself; you bring it to the bench so you can use it.",
      webUse:
        "A Next.js page imports React, a button component, or a helper that talks to the server.",
      purpose: "Imports keep files smaller and let many pages share one well-tested piece of code.",
      whyExample:
        "`useState` is a ready-made React tool. Importing it is why a counter button can remember its number after each click.",
    };
  }

  if (/^export\s+/.test(code)) {
    return {
      explanation:
        "This line exports something from the file. Exporting means other files are allowed to import and reuse this function, component, or value.",
      example: "export default function HomePage() { ... }",
      analogy:
        "Export is like putting a finished product on the shop counter. Other rooms in the building can pick it up; private tools stay in the back.",
      webUse:
        "Each Next.js page file exports the page component so the website can show that route.",
      purpose: "Exports define the public door of a file. Everything else can stay private.",
      whyExample:
        "If HomePage were not exported, the website would not know which component to draw for the home URL.",
    };
  }

  if (/^(async\s+)?function\s+\w+/.test(code) || /^def\s+\w+/.test(code) || /=\s*(async\s*)?\(.*\)\s*=>/.test(code)) {
    const name = code.match(/(?:function|def)\s+(\w+)/)?.[1] ?? code.match(/(?:const|let|var)\s+(\w+)/)?.[1] ?? "this function";
    return {
      explanation: `This starts a function named ${name}. A function is a named set of steps. The steps run only when another line calls ${name}.`,
      example: `function ${name}(input) {\n  return input;\n}`,
      analogy:
        "A function is like a coffee machine button labeled Espresso. You do not rebuild the machine each morning; you press the same button and get the same process.",
      webUse:
        "Web apps use functions for submit handlers, price calculators, and “load user profile” actions.",
      purpose: "Functions avoid copy-paste. One definition can run many times with different inputs.",
      whyExample:
        "A greet function can say Hello to Ada on one page and Hello to Musa on another, without writing the greeting twice.",
    };
  }

  if (/^(export\s+)?(default\s+)?class\s+\w+/.test(code)) {
    const name = code.match(/class\s+(\w+)/)?.[1] ?? "this class";
    return {
      explanation: `This starts a class named ${name}. A class is a blueprint. Objects created from it share the same fields and methods.`,
      example: `class ${name} {\n  constructor(title) { this.title = title; }\n}`,
      analogy:
        "A class is like an architect’s house plan. Many houses can be built from one plan; each house is a separate object with its own address.",
      webUse:
        "Some backends use classes for database models, such as a User class with email and role.",
      purpose: "Classes group data and behavior that belong together.",
      whyExample:
        "Two User objects can both have a login method, while one stores Ada’s email and the other stores Musa’s email.",
    };
  }

  if (/^(const|let|var)\s+\w+/.test(code) || /^[A-Za-z_]\w*\s*=/.test(code)) {
    const name = code.match(/(?:const|let|var)\s+(\w+)/)?.[1] ?? code.split("=")[0]?.trim() ?? "value";
    return {
      explanation: `This creates or updates a variable named ${name}. A variable is a named box that stores a value so later lines can read it.`,
      example: `const ${name} = "student";`,
      analogy:
        "A variable is like a labeled jar in a kitchen. The label is the name; the contents are the value. Later you open the jar named sugar instead of searching every shelf.",
      webUse:
        "A page may store `const cartTotal = 4500` and later show that total in the checkout summary.",
      purpose: "Variables remember information while the program runs.",
      whyExample:
        "If the cart total were not stored, every line that needs the price would have to calculate it again.",
    };
  }

  if (/^if\s*\(/.test(code) || /^if\s+/.test(code)) {
    return {
      explanation:
        "This is an if-statement. The program checks a condition. If the condition is true, it runs the next block. If it is false, it skips that block.",
      example: 'if (password.length < 8) {\n  showError("Password is too short");\n}',
      analogy:
        "An if-statement is like a security guard at a door. If you have a ticket, you enter. If you do not, you stay outside.",
      webUse:
        "Login pages use if-checks to decide whether to open the dashboard or show an error.",
      purpose: "Conditions let one program behave differently for different situations.",
      whyExample:
        "A short password should not create an account. The if-check is the rule that stops that case.",
    };
  }

  if (/^else if\s*\(/.test(code) || /^elif\s+/.test(code)) {
    return {
      explanation:
        "This is an else-if check. It runs only when the earlier if-condition was false, and this new condition is true.",
      example: 'else if (role === "admin") {\n  openAdminPanel();\n}',
      analogy:
        "After the first door is locked, you try the second labeled door. Only one matching door opens.",
      webUse:
        "A site may send admins to /admin, teachers to /class, and students to /learn.",
      purpose: "Else-if handles several exclusive choices in order.",
      whyExample:
        "An admin should not also be treated as a normal student on the same request. Else-if keeps the paths separate.",
    };
  }

  if (/^else\b/.test(code)) {
    return {
      explanation:
        "This is the else branch. It runs when none of the earlier conditions were true. It is the fallback path.",
      example: 'else {\n  showError("Please sign in");\n}',
      analogy:
        "If none of the labeled doors match, else is the default waiting room.",
      webUse:
        "If a visitor is not logged in, the else path can send them to the login page.",
      purpose: "Else makes sure every case still has a defined action.",
      whyExample:
        "Without else, a failed login might do nothing, and the student would not know why the page stayed still.",
    };
  }

  if (/^for\s*\(/.test(code) || /^for\s+\w+\s+in\s+/.test(code) || /\.map\s*\(/.test(code)) {
    return {
      explanation:
        "This starts a loop or a list transform. The program repeats the same steps for each item, instead of writing those steps once per item.",
      example: "for (const product of products) {\n  renderCard(product);\n}",
      analogy:
        "A loop is like a teacher marking a stack of scripts. The same marking steps repeat for student 1, then student 2, until the stack is finished.",
      webUse:
        "Product pages loop over an array to draw one card per item.",
      purpose: "Loops handle lists of unknown length without repeating code by hand.",
      whyExample:
        "A shop with 3 products or 300 products can use the same loop. Only the list changes.",
    };
  }

  if (/^while\s*\(/.test(code) || /^while\s+/.test(code)) {
    return {
      explanation:
        "This starts a while-loop. The program repeats the block for as long as the condition stays true.",
      example: "while (retries < 3) {\n  retries += 1;\n}",
      analogy:
        "A while-loop is like stirring soup until it boils. You keep stirring while the condition “not boiling yet” is true.",
      webUse:
        "A page may retry a failed request while the attempt count is still below 3.",
      purpose: "While-loops repeat when you do not know the exact number of repeats in advance.",
      whyExample:
        "The network may succeed on try 1 or try 3. The loop continues only while failure and remaining retries are both true.",
    };
  }

  if (/^return\b/.test(code)) {
    return {
      explanation:
        "This return line sends a result back to whoever called the function, then stops the function at this point.",
      example: 'return "Hello, " + name;',
      analogy:
        "Return is like handing a finished plate through the kitchen window. The waiter receives the result; the cook stops that order.",
      webUse:
        "A price function returns the total so the checkout page can display it.",
      purpose: "Return is how a function gives an answer to the rest of the program.",
      whyExample:
        "If greet() did not return the message, the page would have nothing to show after calling greet.",
    };
  }

  if (/^try\b/.test(code)) {
    return {
      explanation:
        "This starts a try block. The program attempts the next steps. If one of them fails, control can move to catch instead of crashing the page.",
      example: "try {\n  await saveProfile();\n} catch (error) {\n  showError(error);\n}",
      analogy:
        "Try/catch is like carrying a tray carefully, with a plan for what to do if a glass slips.",
      webUse:
        "Saving a form to the server is wrapped in try/catch so a network error shows a message instead of a blank crash.",
      purpose: "Try blocks isolate risky work and keep the rest of the app alive.",
      whyExample:
        "If Wi-Fi drops during save, the student should see “Could not save,” not a frozen screen.",
    };
  }

  if (/^catch\b/.test(code) || /^except\b/.test(code)) {
    return {
      explanation:
        "This catch block handles an error from the try block. It is the recovery path after something failed.",
      example: 'catch (error) {\n  console.error(error);\n}',
      analogy:
        "Catch is the first-aid kit. The accident already happened; this step treats it.",
      webUse:
        "Upload pages catch zip errors and tell the user the archive could not be read.",
      purpose: "Catch turns a crash into a controlled message or retry.",
      whyExample:
        "A bad zip file should produce a clear error, not stop the whole website.",
    };
  }

  if (/^await\s+/.test(code) || /\bawait\s+/.test(code)) {
    return {
      explanation:
        "This line waits for an asynchronous task, such as a network request, to finish before the next line runs.",
      example: 'const user = await fetch("/api/me").then((r) => r.json());',
      analogy:
        "Await is like waiting for a kettle to boil before pouring tea. You pause this task, but the rest of the kitchen can still work.",
      webUse:
        "Pages await API calls before showing the user’s history or scan results.",
      purpose: "Await keeps the order correct when data arrives later.",
      whyExample:
        "If the page did not wait, it might try to display history before the server answered.",
    };
  }

  if (/^<\/?[A-Za-z]/.test(code) || code.includes("</") || /<[A-Z][\w.]*/.test(code)) {
    return {
      explanation:
        "This is markup or a UI element. It describes something that should appear on the page, such as a heading, button, image, or component.",
      example: "<button>Explain my code</button>",
      analogy:
        "HTML/JSX is like a stage script. Each tag is a prop or actor that should appear in a specific place.",
      webUse:
        "Every website screen is built from these elements: nav bars, forms, cards, and buttons.",
      purpose: "Markup tells the browser what to draw and how the page is structured.",
      whyExample:
        "A button tag is why the user sees a clickable control instead of plain text.",
    };
  }

  if (code === "{" || code === "}" || code === "};" || code === ")" || code === ");" || code.endsWith("{")) {
    return {
      explanation:
        "This brace or bracket opens or closes a block. It tells the program where a function, condition, or object starts and ends.",
      example: "if (ok) {\n  run();\n}",
      analogy:
        "Braces are like the walls of a room. Everything inside belongs to that room; the closing brace is the door back out.",
      webUse:
        "Click handlers and components use braces to group the steps that belong together.",
      purpose: "Without braces, the computer would not know which lines belong to the if, loop, or function.",
      whyExample:
        "The lines inside `if (ok) { ... }` run only when ok is true, because the braces mark that group.",
    };
  }

  return {
    explanation: `Line ${line} in ${filePath} runs this instruction: ${code}. It is one step in the file and usually depends on values created by earlier lines.`,
    example: code,
    analogy:
      "Treat this line as one station on an assembly line. It receives work from the lines above and passes a result to the lines below.",
    webUse:
      "In a web file, even a small call or assignment often prepares data that the page will display or send to the server.",
    purpose: "Each instruction moves the program one step closer to the page’s goal.",
    whyExample:
      "Reading one isolated line is hard. Seeing the same line as a small example makes the job of that step concrete.",
  };
}

export function explainCodeLocally(code: string, filePath: string): {
  overview: string;
  languageHint: string;
  lines: ExplainedLine[];
  truncated: boolean;
} {
  const all = code.replace(/\r\n/g, "\n").split("\n");
  const truncated = all.length > MAX_LINES;
  const slice = all.slice(0, MAX_LINES);
  const hint = languageHint(filePath, code);
  const lines = slice.map((text, index) => {
    const lesson = lessonFor(text, index + 1, filePath);
    return {
      line: index + 1,
      code: text,
      ...lesson,
    };
  });

  const overview = `${filePath} is a ${hint} file with ${all.length} line(s). Each card below explains one line in professional but simple English, then gives a student example, a real-world comparison, how the idea appears on the web, and why that pattern is used.`;

  return { overview, languageHint: hint, lines, truncated };
}
