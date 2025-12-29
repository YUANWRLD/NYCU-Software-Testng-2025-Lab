# **Lab 7 Report**

## **Explanation of Work**

In this lab, the goal is to use LLVM Pass to detect potential command injection vulnerabilities in `system()` calls through fuzzing, while ensuring that safe, static `system()` calls do not trigger false positives.

**1. Identifying Target Functions**

My LLVM pass iterates through all instructions in the module to locate `CallInst` instructions. I specifically look for calls to the function named "system".

**2. Distinguishing Safe vs. Unsafe Calls** 

According to the requirements, `system("echo AAA")` is considered safe because its argument is a compile-time constant string, whereas `system(cmd)` involving user input is a potential injection point.

To distinguish between them, I implemented the following logic:

- I retrieved the first argument of the system call using `call->getArgOperand(0)`.

- I used `stripPointerCasts()` to strip away any type casting instructions (like bitcasts) to access the underlying value.

- I used `isa<Constant>(...)` to check if this underlying value is a compile-time constant.

**3. Instrumentation Strategy**

- Safe Case: If `isa<Constant>` returns true (e.g., for `system("echo AAA")`), the pass ignores this instruction and `continues`. This prevents the fuzzer from crashing on the safe line.

- Unsafe Case: If `isa<Constant>` returns false (indicating a runtime variable), I treated it as a potential vulnerability. I used `IRBuilder` to insert a call to `__demo_crash()` immediately before the system call. This function calls `abort()`, ensuring that AFL++ detects a crash when this specific code path is triggered by the fuzzer.


This approach successfully allows AFL++ to fuzz the program without false positives on the safe system call, while correctly identifying and crashing on the command injection vulnerability triggered by the "FUZZ!" input pattern.

## **Crash fuzzer report**

![img](./assets/crash_report.png)

## **Crash Input**

![img](./assets/crash_input.png)


## **Crash Result**

![img](./assets/crash_result.png)