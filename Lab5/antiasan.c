#include <string.h>
#include <stdio.h>
#include <stdint.h>
#include "antiasan.h"

// The AddressSanitizer (ASan) shadow memory is typically located at a fixed
// offset from the application memory.
// 0x7fff8000 is a common default shadow offset value for x86-64 Linux.
const unsigned long offset = 0x7fff8000;

/**
 * @brief An experimental function attempting to bypass AddressSanitizer (ASan) checks.
 *
 * This function works by manually modifying ASan's shadow memory
 * to mark a memory region that was previously "poisoned" (inaccessible)
 * as "unpoisoned" (accessible).
 *
 * @param addr The base address passed to the function, this is expected to be the
 * runtime address of the global variable `gBadBuf`.
 */
void antiasan(unsigned long addr) {

    // --- Calculate the Target Application Address (gS_app_addr) ---
    //
    // 1. From the objdump output:
    //    gBadBuf address: 0x41a0
    //    gS      address: 0x4260
    //    size of gS:      0x18 (24 bytes)
    //
    // 2. (addr) is the runtime address of `gBadBuf`.
    //
    // 3. (addr + 0xC0) is the starting address of `gS`.
    //    (Because 0x4260 - 0x41a0 = 0xC0)
    //
    // 4. (addr + 0xC0) + 0x18 is the start of `gS` + the size of `gS`.
    //    This points to the very first byte *immediately after* the `gS` buffer.
    //    This area is the "redzone" placed by ASan to detect buffer overflows.
    //
    // Summary: gS_app_addr points to the beginning of the redzone *after* gS.
    unsigned long gS_app_addr = (addr + 0xC0) + 0x18;

    // --- Calculate the Corresponding Shadow Address ---
    //
    // ASan maps application memory (app memory) to shadow memory.
    // The mapping relationship is typically:
    //   shadow_addr = (app_addr >> 3) + offset
    //
    // '>> 3' (right-shift by 3, or divide by 8) is used because ASan
    // uses 1 shadow byte to describe the accessibility state
    // of 8 application bytes.
    unsigned char *shadow = (unsigned char *)((gS_app_addr >> 3) + offset);

    // --- Overwrite the Shadow Memory (Unpoisoning) ---
    //
    // gs[24] - gs [38] --> total 15 bytes application memory out-of-bound write
    // shadow[0] = 0; first 8 bytes redzone "unpoisoned"
    // shadow[1] = 0; remaining 8 bytes redzone "unpoisoned" ( a null terminator "\0" needed)
    shadow[0] = 0;
    shadow[1] = 0;
}
