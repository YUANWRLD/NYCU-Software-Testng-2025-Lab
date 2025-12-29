import angr
import claripy
import struct
import os
import time  # Added for elapsed time calculation

# ----------------------------------------------------------------
# 1. TEA Decryption Logic
# ----------------------------------------------------------------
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

def decrypt_bytes(data_bytes, key_ints):
    v = struct.unpack('<II', data_bytes)
    decrypted_v = decrypt_tea(v, key_ints)
    return struct.pack('<II', *decrypted_v)

# ----------------------------------------------------------------
# 2. Custom SimProcedures (Hooks)
# ----------------------------------------------------------------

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

class HookMemcmp(angr.SimProcedure):
    def run(self, s1, s2, n):
        print(f"[Hook] memcmp comparing {n} bytes")
        size = self.state.solver.eval(n)
        b1 = self.state.memory.load(s1, size)
        b2 = self.state.memory.load(s2, size)
        # Return symbolic condition
        return claripy.If(b1 == b2, claripy.BVV(0, 64), claripy.BVV(1, 64))

class HookCheckLicense(angr.SimProcedure):
    def run(self):
        print("[Hook] check_license -> Returning 1337")
        return 1337

class HookEncrypt(angr.SimProcedure):
    def run(self, v_ptr, k_ptr):
        print("[Hook] encrypt -> NOP (Direct Decrypt Strategy)")
        return v_ptr

# Stubs for file operations to keep state clean
class HookFopen(angr.SimProcedure):
    def run(self, filename, mode): return 3
class HookFseek(angr.SimProcedure):
    def run(self, stream, offset, origin): return 0
class HookFtell(angr.SimProcedure):
    def run(self, stream): return 0
class HookFclose(angr.SimProcedure):
    def run(self, stream): return 0
class HookCtypeBLoc(angr.SimProcedure):
    def run(self):
        # Return a valid pointer to a table where 'isalnum' bit is set
        table = self.state.heap.allocate(384 * 2)
        ptr = table + 128 * 2
        # We don't strictly need to populate it if we skip the filtering loop,
        # but populating it is safer.
        return ptr

# ----------------------------------------------------------------
# 3. Main Solver
# ----------------------------------------------------------------
def main():
    start_time = time.time()  # Start Timer

    binary = "./chal"
    p = angr.Project(binary, auto_load_libs=False)

    # --- Apply Hooks ---
    p.hook_symbol('strlen', HookStrlen())
    p.hook_symbol('memcmp', HookMemcmp())
    p.hook_symbol('check_license', HookCheckLicense())
    p.hook_symbol('encrypt', HookEncrypt())
    p.hook_symbol('fopen', HookFopen())
    p.hook_symbol('fseek', HookFseek())
    p.hook_symbol('ftell', HookFtell())
    p.hook_symbol('fclose', HookFclose())
    p.hook_symbol('__ctype_b_loc', HookCtypeBLoc())

    # --- Calculate v10 (Filesystem Checksum) ---
    # v10 starts at 3. Adds strlen of randStrs.
    rand_strs_addr = p.loader.main_object.get_symbol('randStrs').rebased_addr
    str_lens = []
    for i in range(10):
        ptr = p.loader.memory.unpack_word(rand_strs_addr + i*8)
        l = 0
        while p.loader.memory.load(ptr + l, 1) != b'\x00': l += 1
        str_lens.append(l)
    
    v10_val = 3
    for j in range(100):
        if j not in [13, 27, 87]:
            v10_val += str_lens[j % 10]
            
    print(f"[*] Calculated v10: {v10_val}")

    # --- Setup Simulation ---
    state = p.factory.entry_state()
    
    # Loop Skip Logic
    # We hook at offset 0x172B (Right after 'v10=3' instruction)
    # This preserves the first 'encrypt' call (at 0x1726) logic flow.
    # We skip to 0x1ADC (Instruction after the loop).
    base_addr = p.loader.main_object.min_addr
    hook_addr = base_addr + 0x172B
    jump_dest = base_addr + 0x1ADC
    
    def skip_loop_hook(state):
        print("[*] Skipping file loop. Injecting v10.")
        # Inject v10 at [rbp - 0x268]
        v10_loc = state.regs.rbp - 0x268
        state.memory.store(v10_loc, claripy.BVV(v10_val, 64), endness=p.arch.memory_endness)
        # Jump
        state.regs.rip = jump_dest

    p.hook(hook_addr, skip_loop_hook, length=0)

    # --- Explore ---
    simgr = p.factory.simgr(state)
    target_addr = base_addr + 0x1BE2 # Address of "Correct!" puts call
    
    print("[*] Starting Angr exploration...")
    simgr.explore(find=target_addr)

    if simgr.found:
        print("[*] Success path found!")
        found_s = simgr.found[0]
        
        # Extract the targets (s2 and filename) from stack
        # Logic: 
        # Binary: Enc(Enc(Input)) == s2 OR filename
        # Angr (NOP): Input == s2 OR filename
        # Therefore: Input_Found = s2 (or filename)
        # Real_Input = Dec(Dec(Input_Found))
        
        # Addresses from anal.txt: s2 at rbp-0x228, filename at rbp-0x120
        rbp = found_s.regs.rbp
        t1_val = found_s.memory.load(rbp - 0x228, 8)
        t2_val = found_s.memory.load(rbp - 0x120, 8)
        
        t1_bytes = found_s.solver.eval(t1_val, cast_to=bytes)
        t2_bytes = found_s.solver.eval(t2_val, cast_to=bytes)
        
        print(f"[*] Extracted Target 1: {t1_bytes.hex()}")
        print(f"[*] Extracted Target 2: {t2_bytes.hex()}")
        
        key = [0x11223344, 0x55667788, 0xDEADBEAF, 0xDDEEFF00]
        
        # Decrypt Both Targets TWICE
        # 1. Decrypt Target 1
        d1_once = decrypt_bytes(t1_bytes, key)
        d1_twice = decrypt_bytes(d1_once, key)
        
        # 2. Decrypt Target 2
        d2_once = decrypt_bytes(t2_bytes, key)
        d2_twice = decrypt_bytes(d2_once, key)
        
        print(f"[*] Decrypted Option A: {d1_twice}")
        print(f"[*] Decrypted Option B: {d2_twice}")
        
        # Identify 1.txt (Alphanumeric) vs 2.txt (Mixed)
        opts = [d1_twice, d2_twice]
        sol1 = None
        sol2 = None
        
        # Check alphanumeric
        for o in opts:
            try:
                # remove newline if present for check, though strictly it's 8 bytes
                if o.isalnum():
                    sol1 = o
                else:
                    sol2 = o
            except:
                sol2 = o
        
        # Fallback
        if sol1 is None: sol1 = opts[0]
        if sol2 is None: sol2 = opts[1]
        
        print(f"[*] 1.txt (Alpha): {sol1}")
        print(f"[*] 2.txt (Mixed): {sol2}")
        
        with open("1.txt", "wb") as f: f.write(sol1 + b"\n")
        with open("2.txt", "wb") as f: f.write(sol2 + b"\n")
        
    else:
        print("[!] No solution found. Check hooks or v10 logic.")

    end_time = time.time() # Stop Timer
    print(f"[*] Elapsed time: {end_time - start_time:.4f} seconds")

if __name__ == "__main__":
    main()
