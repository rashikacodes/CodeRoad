export interface CompileErrorMatch {
  concept: string;
  summary: string;
  question: string;
}

interface CompileErrorRule {
  pattern: RegExp;
  concept: string;
  summary: string;
  question: string;
}

const COMPILE_ERROR_RULES: CompileErrorRule[] = [
  {
    pattern: /expected ';'/i,
    concept: "Missing semicolon",
    summary: "A semicolon is missing near this line (often at the end of the previous line).",
    question: "Did you end the previous statement with a semicolon?",
  },
  {
    pattern: /was not declared in this scope/i,
    concept: "Undeclared identifier",
    summary: "The compiler cannot find a variable, function, or type name in this scope.",
    question: "Is there a typo, a missing variable declaration, or a missing #include / using namespace std?",
  },
  {
    pattern: /no matching function for call to/i,
    concept: "Function call mismatch",
    summary: "No overload of that function matches the argument types or count you passed.",
    question: "Do the argument types and number of arguments match what the function expects?",
  },
  {
    pattern: /undefined reference to/i,
    concept: "Linker error",
    summary: "A declared function (such as main) was never defined or could not be linked.",
    question: "Is main spelled correctly and does every declared helper function have a body?",
  },
  {
    pattern: /expected '\}'|expected declaration before '\}'/i,
    concept: "Unbalanced braces",
    summary: "Your opening and closing curly braces { } do not match up.",
    question: "Does every opening '{' have a matching closing '}' in the right place?",
  },
  {
    pattern: /invalid conversion from|cannot convert/i,
    concept: "Type mismatch",
    summary: "A value is being assigned or passed to an incompatible type.",
    question: "Are you mixing incompatible types such as pointers, integers, or strings?",
  },
  {
    pattern: /redefinition of/i,
    concept: "Duplicate definition",
    summary: "The same variable or function name is defined more than once in the same scope.",
    question: "Did you accidentally declare the same name twice?",
  },
  {
    pattern: /no match for 'operator/i,
    concept: "Invalid operator usage",
    summary: "An operator (like <<, >>, +, or ==) is being used on types that do not support it.",
    question: "Are the operands on both sides of the operator the types you intended?",
  },
];

export function explainCompileError(rawMessage: string): CompileErrorMatch {
  for (const rule of COMPILE_ERROR_RULES) {
    if (rule.pattern.test(rawMessage)) {
      return {
        concept: rule.concept,
        summary: rule.summary,
        question: rule.question,
      };
    }
  }

  const cleaned = rawMessage.trim().slice(0, 200);
  return {
    concept: "Syntax or type error",
    summary: cleaned || "The compiler reported an error in your code.",
    question: "Read the first error only; later errors are often caused by it.",
  };
}
