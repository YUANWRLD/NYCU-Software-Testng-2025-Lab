# **Lab 6 Solution Report: Angr & Symbolic Execution**

## **1. Introduction**

The goal of this lab was to analyze a stripped ELF binary (`chal`) to find two specific 8-byte inputs (`1.txt` and `2.txt`) that satisfy the program's constraints and trigger the success message. The binary employs several anti-analysis techniques, including a computationally expensive loop, file system interactions, and a modified TEA (Tiny Encryption Algorithm).

Instead of brute-forcing or purely static analysis, I utilized Angr, a binary analysis framework, to perform symbolic execution. By hooking specific functions and employing a "Direct Decrypt" strategy, I successfully bypassed the complex logic and path explosion issues to solve for the inputs efficiently.

## **2. Methodology**

My approach combined static analysis (using IDA/objdump results) with dynamic symbolic execution via Angr.

### **2.1 Static Analysis & Strategy Formulation**

Upon analyzing `chal` via IDA/objdump, I identified three main obstacles:

- `check_license()`: Contains a loop iterating $10^8$ times, which would cause Angr to hang.
    
    ![img](./assets/check_license.png)

- `v10` Calculation Loop: A loop running 100 times that performs file operations (`fopen`, `ftell`, `fseek`) on `/tmp` files and `/etc/passwd`. Simulating file system states symbolically is slow and error-prone.

    ![img](./assets/v10_cal_loop.png)

- TEA Encryption: The input `s` is encrypted twice using a custom TEA algorithm. Bitwise operations in encryption algorithms often lead to AST (Abstract Syntax Tree) explosion in symbolic execution engines like Z3.

    ![img](./assets/encrypt.png)
    
### **2.2 The "Direct Decrypt" Strategy**

To avoid the overhead of solving the TEA encryption symbolically, I adopted a Direct Decrypt strategy:

- I hooked the `encrypt` function in Angr to **do nothing (NOP)**.

- Consequently, Angr treats the input s in memory as "plaintext" throughout the execution.

- When Angr reaches the final comparison (`memcmp`), it solves for the value that would be at that memory location if encryption hadn't happened. This gives me the Ciphertext (the target values expected by the binary).

- I then implemented the **Reverse TEA Decrypt** algorithm in Python to manually decrypt these target values back to the original inputs.

### **2.3 Bypass Logic**

- **License Check:** I hooked `check_license` to immediately return `1337`, bypassing the delay.

- **Filesystem Loop:** Instead of simulating the loop, I calculated the checksum `v10` statically in Python (simulating the logic found in decompilation) and injected the value directly into memory using a custom hook.

## **3. Challenges and Solutions**

- **Challenge 1: Path Explosion due to `check_license`**

    - The function `check_license` contains a massive for loop.

    - **Solution:** I implemented a SimProcedure to hook this function.

        ```python
        class HookCheckLicense(angr.SimProcedure):
            def run(self):
                print("[Hook] check_license -> Returning 1337")
                return 1337
        ```

- **Challenge 2: Symbolic Execution Stuck on `strlen`**

    - Angr often struggles when calculating the length of symbolic strings, as it tries to branch on every possible null byte location.

    - **Solution:** I hooked `strlen`. If the input argument pointed to symbolic memory (my input flag), I forced it to return `8`. For concrete strings (used in the `v10` calculation), I allowed it to compute the real length.

        ```python
        class HookStrlen(angr.SimProcedure):
            def run(self, s):
                # Critical Hook: If input is symbolic (the flag), return 8 directly.
                # This prevents Angr from getting stuck analyzing symbolic string length.
                try:
                    b = self.state.memory.load(s, 1)
                    if not b.concrete:
                        print("[Hook] strlen called on symbolic data. Returning 8.")
                        return 8
                except:
                    pass

                # Concrete implementation for randStrs
                count = 0
                while True:
                    char = self.state.memory.load(s + count, 1)
                    if self.state.solver.eval(char) == 0:
                        break
                    count += 1
                return count
        ```

- **Challenge 3: Complexity of TEA Encryption**

    - The TEA algorithm involves shifts, XORs, and additions. Solving **Encrypt(Encrypt(Symbolic_Input)) == Target** creates a massive constraint tree that slows down Z3 significantly.

    - **Solution:** As described in the Methodology, I NOP the encrypt function.

        ```python
        class HookEncrypt(angr.SimProcedure):
            def run(self, v_ptr, k_ptr):
                print("[Hook] encrypt -> NOP (Direct Decrypt Strategy)")
                return v_ptr
        ```
    
        I then wrote a Python function decrypt_tea to handle the math offline:

        ```python
        def decrypt_tea(v, k):
            """
            Standard TEA decryption to reverse the 'encrypt' function.
            Binary uses v3 -= 0x61C88647, which is v3 += 0x9E3779B9 (Standard Delta).
            """
            v0, v1 = v[0], v[1]
            k0, k1, k2, k3 = k[0], k[1], k[2], k[3]
            
            # Standard TEA Delta
            delta = 0x9E3779B9
            # Initial sum for decryption is delta * 32
            sum_val = (delta * 32) & 0xFFFFFFFF
            
            for _ in range(32):
                v1 = (v1 - (((v0 << 4) + k2) ^ (v0 + sum_val) ^ ((v0 >> 5) + k3))) & 0xFFFFFFFF
                v0 = (v0 - (((v1 << 4) + k0) ^ (v1 + sum_val) ^ ((v1 >> 5) + k1))) & 0xFFFFFFFF
                sum_val = (sum_val - delta) & 0xFFFFFFFF
                
            return [v0, v1]
        ```

- **Challenge 4: The Filesystem / v10 Loop**

    - The loop iterates 0 to 99, interacting with `/etc/passwd` and random strings. Simulating this is unnecessary overhead.

    - **Solution:**

        - I analyzed the logic: `v10` sums the lengths of specific strings from `randStrs`. The `/etc/passwd` branches (indices 13, 27, 87) do not add to `v10` (based on the else block logic in decompilation).

        - I calculated `v10` in Python (Result: 533).

        - I hooked the instruction immediately following the `check_license` to inject `v10` and jump over the loop.

            ```python
            def skip_loop_hook(state):
                print("[*] Skipping file loop. Injecting v10.")
                # Inject v10 at [rbp - 0x268]
                v10_loc = state.regs.rbp - 0x268
                state.memory.store(v10_loc, claripy.BVV(v10_val, 64), endness=p.arch.memory_endness)
                # Jump
                state.regs.rip = jump_dest
            ```

## **4. Angr Features Used**

- `angr.Project("./chal", auto_load_libs=False)`: Optimized loading to focus only on the main binary.

- `angr.SimProcedure`: Created custom classes (`HookStrlen`, `HookFopen`, etc.) to replace library functions and internal logic.

- `p.hook_symbol(name, procedure)`: Used to replace symbols like encrypt and check_license globally.

- `p.hook(addr, func)`: Used to hook a specific instruction address to inject v10 and perform the jump (skip loop).

- `state.memory.load` / `state.memory.store`: Used to read `randStrs` for calculation and inject the `v10` checksum.

- `state.solver.eval`: Used to concretize the symbolic bytes found at the target memory addresses into actual Python bytes for decryption.

- `simgr.explore(find=...)`: Directed the simulation manager to find the specific address where "Correct!" is printed.

## **5. Execution and Results**

### **Results**

![img](./assets/result.png)

- The solver successfully identified the path to the success message.

    - **Calculated v10:** 533

    - **Target Extraction:** The solver identified that the memory at s was being compared against two targets (derived from `v14` and `v15` XOR with `v10`).

- **Manual Decryption Results:** Applying **Decrypt(Decrypt(Target))** produced two candidates.

    - **Candidate 1:** **b'ST25Fall'** (Alphanumeric)

    - **Candidate 2:** **b'\x8b\x1bn8N\xc1>\xb4'** (Mixed/Special characters)

- **Elapsed Time:** The script solves the challenge in approximately 20 seconds on a standard machine, thanks to the aggressive hooking and skipping of loops.

- **Generated Files**

    - `1.txt`:  **b'ST25Fall'**

    - `2.txt`: **b'\x8b\x1bn8N\xc1>\xb4'**

    > Both inputs were verified to pass the checks in `validate.sh`.
    ![img](./assets/validate.png)