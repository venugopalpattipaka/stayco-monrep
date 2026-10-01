# Phase 3 isolated verification results

Verified on 2026-09-16. The environment blocker is resolved for this verification copy.
The existing InventoryService is not ready for booking integration: compilation and six focused tests fail.
No production data, deployment, global PATH, npm configuration, registry, OneDrive settings or Java installation was changed.

## Environment inspected

Original repository: `C:\Users\vpatt\OneDrive\Documents\ChatGPT\StayO Website`.

| Inspection            | Observed result                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `node --version`      | v20.20.1                                                                                                                        |
| `npm --version`       | 10.8.2                                                                                                                          |
| `where.exe node`      | `C:\Program Files\nodejs\node.exe`; `C:\Users\vpatt\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe` |
| `where.exe npm`       | `C:\Program Files\nodejs\npm`; `C:\Program Files\nodejs\npm.cmd`                                                                |
| `java -version`       | Java 1.8.0_451, build 25.451-b10                                                                                                |
| `where.exe java`      | `C:\Program Files (x86)\Common Files\Oracle\Java\java8path\java.exe`                                                            |
| Lockfile              | `pnpm-lock.yaml`; installed module metadata reports pnpm 11.19.0                                                                |
| Toolchain declaration | `.mise.toml` requests Node 22 and pnpm 10.34.3; this differs from installed tooling                                             |
| Reparse points        | OneDrive, Documents, ChatGPT, and the repository root all have ReparsePoint attributes                                          |
| Non-reparse ancestors | `C:\`, `C:\Users`, `C:\Users\vpatt`                                                                                             |

The complete package manifest is retained unchanged as `package.json` in the repository and verification copy.
Its scripts are dev, build, preview, test, test:unit, test:coverage, test:integration, test:rules,
test:e2e, test:a11y, test:ci, test:watch, emulators, seed, format, format:check, and typecheck.
Functions uses `build: tsc` and `serve: npm run build && firebase emulators:start --only functions`.
No package versions or lockfiles were changed or newly installed.

Vitest uses Node by default, with jsdom directives on component tests; it includes
`src/**/*.test.ts` and `functions/tests/**/*.test.ts`. Existing Firebase emulator ports are Auth 9099,
Firestore 8088, Storage 9199, Functions 5001, UI 4008, hub 4408 and logging 4508.
The verification emulator used a separate loopback port 18088.

## Reproduced original failure

Command: `npm --prefix functions run build`

Working directory: `C:\Users\vpatt\OneDrive\Documents\ChatGPT\StayO Website`.

```text
> build
> tsc

node:fs:2741
      const stats = binding.lstat(baseLong, true, undefined, true /* throwIfNoEntry */);
                            ^
Error: EPERM: operation not permitted, lstat 'C:\Users\vpatt'
    at Object.realpathSync (node:fs:2741:29)
    at toRealPath (node:internal/modules/helpers:58:13)
    at Module._findPath (node:internal/modules/cjs/loader:740:22)
    at resolveMainPath (node:internal/modules/run_main:34:23)
    at Function.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:156:24)
    at node:internal/main/run_main_module:28:49 {
  errno: -4048,
  code: 'EPERM',
  syscall: 'lstat',
  path: 'C:\\Users\\vpatt'
}
Node.js v20.20.1
```

This happens during entrypoint realpath resolution before TypeScript or application code runs.
Cache/temp overrides had already reproduced the failure. Reparse points are confirmed, but the observations
do not isolate OneDrive alone as its cause; the sandbox also restricts ancestor-path access.

## Isolated copy

`C:\Temp\stayo-phase3-verify` is a newly created regular directory. `C:\` and `C:\Temp` are also regular
directories without reparse-point ancestry. Source files were materialized, excluding `.env*`, `.firebaserc`,
`.git`, `.firebase`, emulator data and generated Functions output. Dependencies were copied from the existing
installation. All 2,364 dependency junctions were recreated with targets inside the isolated copy;
these internal package-manager links do not point back into OneDrive. Generated pnpm command shims were
mechanically relocated inside the copy to remove their original absolute NODE_PATH references.

The portable Node runtime already available on this machine was copied locally: **24.19.0**.
Node 24 supports the installed jsdom 30 test runtime. The existing portable JDK under
`.tools/temurin21/jdk-21.0.12.1+1` was copied locally and reports **Temurin 21.0.12.1**.
The system Java remains 8. Portable runtimes are invoked by explicit paths or copy-local command shims.
No permanent or process-level PATH assignment was made by these scripts.

SHA256 identity checks match source and copy:

- `functions/src/inventoryService.ts`: `8BC8A1260F32AB72948BEAAB6091628E9AD7E0E9F11549545CD83D6FAAC8D670`
- `pnpm-lock.yaml`: `125460C4E8FC3E2A99F1761FD14A33AA4ACDCA5CA690F574DDB86D55778D56DE`

Scripts in the original repository:

```powershell
# Creation refuses an existing destination; choose a new verification directory for another snapshot.
.\scripts\New-Phase3VerificationCopy.ps1 -Destination C:\Temp\stayo-phase3-verify-next
.\scripts\Invoke-Phase3Verification.ps1 -VerificationRoot C:\Temp\stayo-phase3-verify-next
```

Run the verification script from the original repository so its source-path relocation uses the correct root.
The isolated copy and logs are retained for inspection; no cleanup deleted source files.

## Exact verification results

Logs: `C:\Temp\stayo-phase3-verify\verification-20260916-235514`.
`results.json` captures executable, arguments and exit code for each scripted check.

| Check                           | Result                                             |
| ------------------------------- | -------------------------------------------------- |
| Functions TypeScript `--noEmit` | Failed, TS2345 at inventoryService.ts:113          |
| Normal Functions build          | Failed with the same TS2345                        |
| InventoryService tests          | 2 passed, 6 failed                                 |
| Full Vitest suite               | 76 passed, 6 failed, 5 emulator-only tests skipped |
| Existing backend tests          | 15 passed                                          |
| Frontend typecheck              | Passed                                             |
| Frontend build                  | Passed; existing large-chunk warning               |
| Separate Firestore rules run    | 5 passed                                           |

The compiler failure is an optional `quantity` from the block schema passed into `assertCatalogue`,
which requires a number. It is an application type error now visible after resolving the environment blocker.

Six failing behavioral checks are preserved in `functions/tests/inventoryVerification.test.ts`:

1. A duplicate hold at full capacity is rejected before the existing allocation is recognized.
2. Confirmation accepts a hold whose deadline has passed.
3. Expiry releases a hold before its deadline.
4. Unblocking with a different block ID removes the original block.
5. Blocking one of ten pooled rooms incorrectly makes the remaining nine unavailable.
6. A block may reserve more than the configured capacity.

The valid multi-night confirmation test passes with all reads before writes, and the cross-owner block test passes.
These are behavioral tests using the existing transactional memory double; they do not prove contention safety.
No implementation changes were made to InventoryService, createBooking, Razorpay, expiry or calendar workflows.

## Emulator verification

The cached Firestore emulator v1.22.0 JAR was copied into `.runtime/firestore-emulator.jar`.
It ran using portable Java 21 with no import/export or production configuration:

```powershell
& 'C:\Temp\stayo-phase3-verify\.runtime\jdk21\bin\java.exe' -jar 'C:\Temp\stayo-phase3-verify\.runtime\firestore-emulator.jar' --host 127.0.0.1 --port 18088 --project_id demo-stayo-rules-test --single_project_mode true --single_project_mode_error true --rules 'C:\Temp\stayo-phase3-verify\firestore.rules'
```

In a separate process in the verification copy:

```powershell
$env:FIRESTORE_EMULATOR_HOST = '127.0.0.1:18088'
& '.\.runtime\node.exe' node_modules/vitest/vitest.mjs run src/services/firestore.rules.test.ts
```

The rule-test project ID now explicitly uses the `demo-` prefix. All five tests passed.
Only the temporary verification emulator was stopped afterward; no other Java process was stopped.
Real inventory contention, payment/expiry races and provider integration remain unverified.
Multi-unit booking stays disabled pending the code fixes and those integration checks.
