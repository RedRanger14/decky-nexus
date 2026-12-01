// Registry of games the plugin supports. v1: Slay the Spire 2 only.
// appid is the Steam app ID; nexusDomain is the game's slug on nexusmods.com.

import type { InstallMode } from "./api";

/** Every Nexus mod id that IS a framework for this game: the primary one,
 * the extras, and every alias of both.
 *
 * Frameworks arrive through Step 1, not the mod list, so anything asking
 * "is this installed?" has to count them or it reports the game's own
 * foundations as missing. The health check learned this when it called all
 * 77 of a Stardew setup's mods broken for want of SMAPI; the mod page had
 * the same bug for longer and more quietly, because it only counted the
 * PRIMARY framework - so Cyberpunk's CET read as present while RED4ext,
 * ArchiveXL, TweakXL and redscript all showed as "needs installing" on
 * every mod page that required them. Michael found it: "some required mods
 * that are installed are being marked as orange".
 *
 * One function, every caller, so the two can never disagree again.
 */
/** Mods the built-for-an-older-patch rule must never skip: the game's
 * framework, plus any dll loader other mods load through. */
export function stalenessExemptModIds(game: SupportedGame): number[] {
  return [...frameworkModIds(game), ...(game.me3?.loaderModIds ?? [])];
}

export function frameworkModIds(game: SupportedGame): number[] {
  return [
    game.framework?.nexusModId,
    ...(game.framework?.aliasModIds ?? []),
    ...(game.extraFrameworks ?? []).flatMap((fw) => [
      fw.nexusModId,
      ...(fw.aliasModIds ?? []),
    ]),
  ].filter((id): id is number => typeof id === "number");
}

export type LogAdapter =
  /** Godot games: ~/.local/share/<userDirName>/logs/godot.log */
  | { kind: "godot"; userDirName: string }
  /** SMAPI games: ~/.config/<configDirName>/ErrorLogs/SMAPI-latest.txt */
  | { kind: "smapi"; configDirName: string }
  /** redscript games (Cyberpunk): <install>/r6/logs/redscript_rCURRENT.log.
   * No field needed - the log lives inside the game folder, which the
   * backend already knows. Read by the health check rather than by the
   * load-status badges: redscript reports on FILES, not on mods, so it
   * answers "did your script stack compile" rather than "did this mod
   * load". */
  | { kind: "redscript" };

export interface UserTool {
  name: string;
  /** Game-root-relative file proving it is installed. */
  detectFile: string;
  /** Where the user downloads it. */
  url: string;
  /** A path inside the download that identifies it (any wrapper folder). */
  zipMarker: string;
  /** The folder in the download whose contents go beside the game's exe. */
  zipSubdir: string;
  /** What reset removes. */
  cleanupPrefixes: string[];
  /** Why someone would want it, one sentence. */
  why: string;
}

export interface GameFramework {
  /** Community mod loader most mods require (e.g. SMAPI) */
  name: string;
  /** Filename prefix inside the install dir that proves it's installed */
  detectFile: string;
  /** Step 1's line when "Most <game> mods require <name>" is not true:
   * KCD2's top 12 mods and QoL & Extras all run without LuaDB. */
  stepNote?: string;
  /** Where to learn about installing it */
  url: string;
  /** The framework's own Nexus mod id - downloads route through Nexus so
   * the author gets credit and download counts */
  nexusModId?: number;
  /** Other Nexus mod ids that ARE this framework (mirrors/repacks) - mod
   * requirements point at any of them, and all should read as installed
   * once the framework is. */
  aliasModIds?: number[];
  /** How the framework archive installs: SMAPI's install.dat method, or
   * flatten-and-copy into the game dir (SKSE-style) */
  installKind?: "smapi" | "copyRoot" | "masseffectBink";
  /** Skip files whose name contains any of these (case-insensitive) when
   * auto-picking the download - filters out other stores' builds (e.g.
   * SKSE publishes Steam and GOG variants on the same mod page) */
  avoidFileKeywords?: string[];
  /** copyRoot target relative to the game root when the loader lives
   * deeper (UE4SS: "Pal/Binaries/Win64") */
  installSubdir?: string;
  /** Steam launch options needed after install; {install_path} is replaced */
  launchOptionsTemplate?: string;
  /** The framework IS an ordinary Nexus mod that installs into the mods
   * folder like any other - Slay the Spire 2's BaseLib. Step 1 then routes
   * through the normal mod installer instead of the framework one, which
   * flattens archives into the game root and would scatter BaseLib's files
   * across mods/ instead of mods/BaseLib/. */
  installAsMod?: boolean;
  /** A collection that lists this loader gets the exact file it pins, not
   * the newest. For loaders whose mods break across versions: FF12's Lua
   * Loader 2.x rejects scripts written for 1.9 that a collection pins. */
  collectionPinsVersion?: boolean;
  /** Every mod for the game needs this loader, and the game's collections
   * never list it because players outside the plugin install it by hand
   * (RDR2's ScriptHook lived on dev-c.com). A finished collection then
   * installs it even though the collection does not pin it. */
  collectionAlwaysInstalls?: boolean;
  /** Reset-to-vanilla: game-root files AND directories starting with any
   * of these prefixes belong to the framework (copyRoot installs keep no
   * manifest) and are removed on reset (e.g. ["skse64"]). */
  cleanupPrefixes?: string[];
  /** Reset-to-vanilla: mods the framework bundles with itself (SMAPI
   * ships ConsoleCommands and SaveBackup). No install record exists for
   * them, so reset has to be told they belong to the loader. */
  frameworkModFolders?: string[];
  /** Game files this framework OVERWRITES, game-root-relative.
   *
   * copyRoot deletes whatever it lands on, and for most loaders that is
   * fine because the loader is a new file. Shadow of War's is not: its
   * dll loader ships a patched copy of the game's own bink2w64.dll and
   * writes it straight over the original, so without a backup the only
   * way back to vanilla is a Steam file verification - a 100GB download
   * on a handheld, for a 367KB file we had in our hands.
   *
   * Each is copied once to <path>.decky-nexus.bak before the framework
   * lands, and reset puts it back through the same restore machinery the
   * prefix tools use. */
  backupFiles?: string[];
}

export interface SupportedGame {
  appId: number;
  displayName: string;
  nexusDomain: string;
  /** Directory name under steamapps/common/ */
  installDirName: string;
  /** Where drop-in mods live, relative to the install dir */
  modsSubdir: string;
  /** Game keeps separate save files for modded and unmodded play */
  moddedSaveWarning: boolean;
  /** Process name (comm) used to detect the game is running */
  processName: string;
  /** How to read the game's mod-loader diagnostics. Absent = no
   * load-status badges or game-log viewer for this game. */
  logAdapter?: LogAdapter;
  /** The game shows its own launcher before starting, so the long grey
   * screen begins when the user presses Play THERE, not when they press
   * Launch here. The wait notice has to warn about it in advance. */
  ownLauncher?: boolean;
  /** Mod count above which the startup wait is minutes rather than a
   * moment. Defaults to 400, which was measured on Bethesda games; a game
   * paying a heavy per-mod startup cost sets its own. */
  longWaitAtMods?: number;
  /** Required community mod loader, if the game has one */
  framework?: GameFramework;
  /** Additional frameworks beyond the primary (CP77 script mods need
   * 3-4 at once) - installed together by the one-button Step 1. */
  extraFrameworks?: GameFramework[];
  /** Optional tools the plugin may not fetch or redistribute, installed
   * from the USER'S OWN download (found in Downloads or Desktop by what is
   * inside the zip). Lenny's Mod Loader for RDR2: not on Nexus, behind a
   * browser check, and licensed against redistribution. */
  userTools?: UserTool[];
  /** Upgrade the Proton prefix's VC++ runtime, during Step 1 and via a
   * repair row whenever it falls behind. Games' own Steam install
   * scripts leave an ancient CRT in the prefix - CP77's is 2019
   * (14.28), Skyrim's is 2017 (14.0) - and any mod binary that links
   * the runtime dynamically then fails to load: CET and RED4ext with
   * error 998, and 37 of Skyrim's SKSE plugins with nothing but "fatal
   * error occurred while loading plugin" in the SKSE log. */
  prefixRuntimeFix?: boolean;
  /** Script-extender log under the prefix's Documents/My Games, e.g.
   * "Skyrim Special Edition/SKSE/skse64.log". Reading it tells us which
   * DLL plugins the extender refused to load, so a stale mod can be set
   * aside instead of stopping the game with a modal the user has to
   * guess at. */
  scriptExtenderLog?: string;
  /** The exception address of a known, reproducible boot crash for this
   * game, as it appears in the crash log (e.g. "01D74A0"). Enables the
   * automated hunt: it has to know WHICH crash it is chasing, because
   * mods also crash on forms their own disabled plugins used to provide
   * and those say nothing about the fault. */
  crashSignature?: string;
  /** DLLs the automated hunt must NOT park. Everything else is set aside
   * for the duration: with half the load order off, any SKSE plugin that
   * looks up a form from its own plugin crashes, and the hunt cannot tell
   * that apart from progress. These are the ones the game needs anyway. */
  huntKeepDlls?: string[];
  /** Written only once the game is in the world, not at the menu - the
   * save-load hunt's pass condition. Papyrus for Bethesda games; needs
   * bEnableLogging=1, which enablePapyrusLogging sets. */
  inGameLog?: string;
  /** The ini holding [Papyrus], so the log above can be switched on. */
  inGameLogIni?: string;
  /** RE Engine pak-patch chain (RE4 remake): every .pak in an archive
   * takes the next re_chunk_000.pak.patch_XXX.pak number in the game
   * root; uninstalls renumber survivors to close the gap. */
  pakPatchLayout?: boolean;
  /** Cyberpunk's layout: game-root-relative payloads across known roots
   * (bin/red4ext/r6/engine/archive) with exact-file records; bare
   * .archive files go flat into archive/pc/mod. */
  cp77Layout?: boolean;
  /** Mod folders bulk operations must never remove (framework components) */
  protectedModFolders?: string[];
  /** How mods install: per-mod folders (default), merged into a shared
   * data dir with per-file manifests and plugins.txt activation (Skyrim),
   * or the me3 tier (FromSoft) where mods live outside the game folder
   * entirely and a generated .me3 profile activates them. */
  installMode?: InstallMode;
  /** FromSoft games loaded by me3. The game folder is never written to:
   * me3 boots the real exe instead of the anti-cheat launcher, so mods
   * live in the plugin's own profile dir. Matchmaking stays blocked and
   * modded saves stay separate - both enforced in the backend, not
   * offered as settings. */
  me3?: {
    /** Real exe me3 runs, relative to the install dir - shown to the
     * user so it's clear the anti-cheat launcher is bypassed, not
     * patched or replaced. */
    gameExe: string;
    /** Mods everyone installs first, named in the setup copy */
    headlineMod?: string;
    /** Nexus mod ids of dll loaders that other mods load THROUGH.
     *
     * Exempt from the built-for-an-older-patch rule. A proxy loader does
     * not search the game's code for a signature, so a game patch cannot
     * age it out - Elden Mod Loader was last updated in 2022 and boots
     * clean on a 2026 build. These are not the game's framework (me3 is,
     * and we ship it), so frameworkModIds does not cover them: without
     * this the date rule skipped every mod in a collection including the
     * one that works. Michael: "it skipped every mod again!"
     */
    loaderModIds?: number[];
  };
  /** dataDir mode: plugins.txt path relative to the Proton prefix's
   * AppData/Local (e.g. "Skyrim Special Edition/plugins.txt") */
  pluginsTxtSubpath?: string;
  /** dataDir mode: how plugins.txt activates a plugin. "starred"
   * (SSE/FO4): '*Name.esp'; "listed" (FNV/FO3/2011 Skyrim): presence in
   * the file IS activation. Default starred. */
  pluginsTxtStyle?: "starred" | "listed";
  /** Curated "start here" mods featured as the browse page heroes */
  recommendedModIds?: number[];
  /** Frameworkless games whose stock launcher hangs under Proton (FO3's
   * 2008 launcher freezes at the Play screen and never finishes first-run
   * setup): a one-tap Step swaps the launcher for the game exe and seeds
   * the Documents ini the launcher would have created. Carries the
   * setupInis application too - there's no framework step to do it. */
  launcherBypass?: {
    launchOptionsTemplate: string;
    /** Game-dir default ini to copy into Documents when missing. */
    seedIni?: { sourceRel: string; prefsSubpath: string };
  };
  /** Games that ship a native Linux build that mod loaders can't hook:
   * when nativeMarker exists in the install dir, mods need the Windows
   * build - offer a one-tap switch to the given Proton tool. */
  protonRequired?: {
    /** File that only exists in the native Linux build */
    nativeMarker: string;
    /** Steam Play tool name to force (e.g. "proton_experimental") */
    tool: string;
  };
  /** The Witcher 3's layered layout: "mod" and "dlc" prefixed folders,
   * menu-XML filelist registration, and a script-conflict gate. */
  witcherLayout?: boolean;
  /** Flat-file games (Cyberpunk archive/pc/mod): the game loads FILES
   * from the mods dir, not folders - installs move matching files flat
   * with per-file records. Lists the loadable extensions. */
  flatModExtensions?: string[];
  /** Helldivers 2: mods are <hash>.patch_N file swaps dropped flat into
   * data/, renumbered per archive hash so two mods patching the same
   * archive coexist instead of the second silently overwriting the first. */
  hd2Layout?: boolean;
  /** Monolith's Middle-earth games (Shadow of Mordor, Shadow of War):
   * the archive extension the engine reads, which is also the flag that
   * turns the shared router on. Mods are told apart by what the download
   * holds - a PacketLoader/ tree, a proxy dll or .asi, a game/ tree of
   * loose replacements, a whole archive, or a bare plugin dll - because
   * no two authors on these games describe an install the same way. */
  monolithArchiveExt?: string;
  /** Mods that must never take a hero slot: desktop tools with big
   * endorsement counts (mod managers) that a Gaming Mode plugin cannot run
   * and should not showcase. The install-time tool refusal still catches
   * them if someone finds them by search. */
  heroExcludeModIds?: number[];
  /** What a requirement pill should say instead of "not needed (this
   * plugin does its job)" for one of the ids above.
   *
   * Mass Effect needs this because the generic line is a lie there. The
   * plugin does NOT do ME3Tweaks Mod Manager's job: it installs Mod
   * Manager and drives it, behind the Merge mod support step. Michael,
   * seeing it listed as a required mod on the community patches: "is that
   * not confusing for the user if they dont need it?" They do need it;
   * what they do not need is to install it themselves. */
  managedRequirementNotes?: Record<number, string>;
  /** Mods that can never work through this plugin, with the reason shown on
   * the tile badge and the mod page. Curated, deliberately short: only for
   * mods popular enough that people WILL try them, where failing at install
   * time reads as our bug. */
  incompatibleMods?: Record<number, string>;
  /** Mods whose page splits ONE working mod across several REQUIRED files.
   *
   * SSE Engine Fixes is the famous one: its SKSE plugin and its preloader
   * are separate downloads, they install to different places (Data/SKSE/
   * Plugins and the game root), and installing only the first leaves the
   * game refusing to boot with "Engine Fixes did not pre-load". A player
   * cannot be expected to know a mod page has a second half.
   *
   * mod id -> substrings matched case-insensitively against the other files'
   * names. Curated on purpose: multiple MAIN files usually means
   * alternatives (SKSE's Steam and GOG builds), and installing all of those
   * would be actively wrong.
   *
   * The object form adds untilGame: the companion applies only while the
   * game binary's version is BELOW that. Engine Fixes' own beta says "The
   * SKSE preloader is no longer required for 1.7.99", so on 1.7.99+ the
   * preloader must stop coming along. */
  companionFiles?: Record<
    number,
    (string | { pattern: string; untilGame?: string })[]
  >;
  /** Frostbite games (Battlefront II): mods are .fbmod archives that must be
   * COMPILED into a ModData tree, and the game is redirected at it. There is
   * no per-mod install - any change recompiles the whole enabled set - so
   * these games route through the frosty* backend calls rather than the
   * normal installer. See docs/frosty-swbf2/WORKING.md. */
  frostbite?: boolean;
  /** The Steam beta branch the game's mods are made for. Step 1 and
   * collection installs switch the game to it (Steam then downloads the
   * difference); reset to vanilla returns it to "public". */
  steamBeta?: { name: string; label: string };
  /** Shown as a banner at the top of the QAM panel: support for this game
   * is real but rough. Honest signposting beats silent rough edges. */
  underConstruction?: string;
  /** Shown near the top of the QAM panel for good: what a player must know
   * about modding this game that no Step can do for them (RDR2: mods are
   * Story Mode only). Unlike underConstruction, it stays once support is
   * finished. */
  gameNote?: string;
  /** A mod loader for this game opens a console window.
   *
   * Harmless on Windows, where it sits behind the game on a desktop. Under
   * gamescope it is a second window and the compositor presents THAT, so
   * the game appears not to launch while running perfectly behind it.
   * Shadow of War's Packet Loader does this, and its own `log = 0` does
   * not turn it off - measured, not assumed.
   *
   * titlePrefix is matched against window titles; the window is unmapped,
   * never closed, because it belongs to the game's process. */
  loaderConsole?: { titlePrefix: string; name: string };
  /** ReShade support: where the game's exe lives (injector files land
   * there), and the launch options Proton needs to load a native dxgi. */
  reshade?: { subdir: string; launchOptionsTemplate: string };
  /** Shown at the top of the game panel until the given Documents-file
   * exists - for games that must run once before modding works (their
   * launcher creates the activation config on first run). For
   * launcherBypass games this renders as a "launch once" checklist Step
   * instead of a banner. */
  firstRunNotice?: {
    message: string;
    /** Documents-relative file whose existence clears the notice */
    goneWhenDocsFile: string;
  };
  /** Windows exe patchers this game's modding scene depends on (FO3's
   * ESM Patcher, Anniversary Patcher): downloaded from Nexus Mods and
   * run inside the game's Proton prefix by a one-tap checklist Step.
   * Success is judged by the files each tool exists to modify. */
  prefixTools?: Array<{
    name: string;
    nexusModId: number;
    description: string;
    /** This tool cannot run headless, so it is never launched
     * automatically - it is listed as an optional manual job instead.
     *
     * Used by the Fallout 3 ESM Patcher, which its own page describes as
     * "run the exe installer ... both destination locations in the
     * installer are towards your Fallout 3 Data folder": a GUI with two
     * path fields. It is a bespoke Delphi program with no command line at
     * all - no Inno or NSIS silent switch to reach for - so feeding it
     * Enter presses does nothing and it sat there for the full five-minute
     * timeout, producing no output and changing nothing, while Step 3
     * reported "(1)" forever.
     *
     * The Anniversary Patcher next to it DOES work headless (verified: exe
     * downgraded to 1.7.0.3 on device), so this is per-tool rather than
     * per-game. */
    needsDesktopMode?: boolean;
    /** Substring picking the tool exe inside the archive */
    exeHint?: string;
    /** Skip download files whose name contains any of these */
    avoidFileKeywords?: string[];
    /** Game-root-relative files whose change proves the tool worked */
    verifyChangedFiles: string[];
    /** What this tool backed up, and where it goes, so reset can undo it:
     * [backup, original]. Reset removes mods; a tool that rewrote the game
     * exe is not a mod, and leaving it in place made "reset game modding"
     * come back with Step 3 still ticked and nothing a user could do about
     * it. Only set this where the tool makes the backup itself. */
    restoreOnReset?: [string, string];
    timeoutSec?: number;
  }>;
  /** Every directory this game's mods write into, relative to the game
   * root and BESIDES modsSubdir.
   *
   * Reset removes mod files by install record, so an ordinary uninstall is
   * fine - but a record lost to an interrupted install leaves a file no
   * reset can find. Two orphaned .reds files in Cyberpunk's r6/scripts had
   * been failing redscript compilation for weeks, and one bad .reds
   * disables EVERY script mod. Declared here so the baseline covers them
   * and reset can tell an orphan from a game file. */
  modWriteDirs?: string[];
  /** Games whose built-in gamepad support is broken/removed (FO3 lost
   * its when GFWL was excised): a persistent note telling the user how
   * to play on controller. */
  controllerNotice?: string;
  /** Launcher-selected modules (Bannerlord): activation lives in an XML
   * under Documents in the Proton prefix; module Ids come from each
   * module's SubModule.xml. */
  launcherXmlSubpath?: string;
  /** UE4SS games: where script/Blueprint mods route. Lua and native mods
   * become folders (with enabled.txt) under modsSubdir; Blueprint paks go
   * flat into logicModsSubdir. Absent = UE4SS mods are refused. */
  /** PalSchema (Palworld): json-schema mods live under the framework's own
   * mods dir. Presence routes json-shaped payloads there. */
  palSchema?: {
    modsSubdir: string;
  };
  ue4ss?: {
    modsSubdir: string;
    logicModsSubdir: string;
  };
  /** Ini blocks required for mods to load at all (e.g. Fallout 4's
   * loose-files invalidation). Applied automatically after the framework
   * installs; files are created if missing. */
  setupInis?: Array<{
    prefsSubpath: string;
    section: string;
    settings: Record<string, string>;
  }>;
}

export const SUPPORTED_GAMES: Record<number, SupportedGame> = {
  1086940: {
    appId: 1086940,
    displayName: "Baldur's Gate 3",
    nexusDomain: "baldursgate3",
    installDirName: "Baldurs Gate 3",
    // Unused by the bg3 install mode (mods live in the Larian profile in
    // the Linux home, not under the game), but the scanner APIs take it.
    // DELIBERATELY not "Data": the generic folder-mode reset removes every
    // subfolder of modsSubdir, so if a future call ever fell through with
    // the wrong mode, "Data" would have it deleting the game's own files.
    // "Mods" does not exist under the game root on the native build, so a
    // fall-through removes nothing.
    modsSubdir: "Mods",
    installMode: "bg3",
    moddedSaveWarning: true,
    // The native Linux build's binary is an ELF, not a PE - version
    // matching reads nothing from it and quietly no-ops.
    processName: "bin/bg3",
    //
    // Recon (Legion, 2026-08-31): SteamOS installs the NATIVE build
    // (bin/bg3, no Proton prefix). Mods are LSPK v18 paks registered in
    // modsettings.lsx; the profile tree only exists after the game has
    // run once, hence the notice below. The Script Extender does not run
    // on the native build, so SE-only mods cannot work here at all.
    firstRunNotice: {
      message:
        "Launch Baldur's Gate 3 once before installing mods. The first " +
        "run creates the mod list that installs are registered in.",
      goneWhenDocsFile:
        "~/.local/share/Larian Studios/Baldur's Gate 3/PlayerProfiles/" +
        "Public/modsettings.lsx",
    },
    // Windows DLL injection: these load via bink2w64/DWrite beside
    // bg3.exe, and the native Linux build has neither the exe nor a
    // Windows loader path. Both are top-10 popular, so failing at install
    // time would read as our bug.
    heroExcludeModIds: [944, 945],
    incompatibleMods: {
      944:
        "Native Mod Loader injects a Windows DLL beside bg3.exe. The " +
        "native Linux build of the game that SteamOS installs has no " +
        "bg3.exe and no DLL loading, so there is nothing for it to hook.",
      945:
        "Native Camera Tweaks is a Windows DLL loaded by Native Mod " +
        "Loader, and neither can run on the native Linux build of the " +
        "game that SteamOS installs.",
    },
    // No under-construction banner. It said Script Extender mods cannot
    // run and load order is not editable yet, both of which the plugin now
    // handles by itself: SE mods and everything requiring them arrive
    // switched off with the reason, and the install order is written for
    // you. Michael, 2026-09-08, with the #1 collection booting clean: "we
    // need to remove the underconstruction flag." Same call as Helldivers
    // 2 below - the field stays available for the next rough edge.
  },
  2868840: {
    appId: 2868840,
    displayName: "Slay the Spire 2",
    nexusDomain: "slaythespire2",
    installDirName: "Slay the Spire 2",
    modsSubdir: "mods",
    moddedSaveWarning: true,
    processName: "SlayTheSpire2",
    logAdapter: { kind: "godot", userDirName: "SlayTheSpire2" },
    recommendedModIds: [103, 137], // BaseLib, RitsuLib - the ecosystem libraries
    // BaseLib is this game's SMAPI - Michael's observation, and the mods
    // agree: five of one collection's mods declare it, and Enchanted
    // Offerings installed on its own did not load at all without it
    // ("Tried to load mod EnchantedOfferings, but it depends on mods which
    // have not been loaded: BaseLib!"). Nobody should have to know that.
    framework: {
      name: "BaseLib",
      detectFile: "mods/BaseLib/BaseLib.dll",
      url: "nexusmods.com/slaythespire2/mods/103",
      nexusModId: 103,
      installAsMod: true,
      frameworkModFolders: ["BaseLib"],
    },
  },
  413150: {
    appId: 413150,
    displayName: "Stardew Valley",
    nexusDomain: "stardewvalley", // verified: game id 1303, ~32k mods
    installDirName: "Stardew Valley",
    modsSubdir: "Mods", // SMAPI convention
    moddedSaveWarning: false, // saves are shared between modded/vanilla
    processName: "StardewValley", // TODO verify comm name on device
    framework: {
      name: "SMAPI",
      detectFile: "StardewModdingAPI",
      url: "smapi.io",
      nexusModId: 2400, // verified: "SMAPI - Stardew Modding API" by Pathoschild
      launchOptionsTemplate: '"{install_path}/StardewModdingAPI" %command%',
      // Verified on device: SMAPI leaves StardewModdingAPI{,.dll,.deps.json,
      // .runtimeconfig.json,.xml} plus the smapi-internal/ directory. Its
      // save-backups/ folder is deliberately NOT listed - that's user data.
      cleanupPrefixes: ["StardewModdingAPI", "smapi-internal"],
      frameworkModFolders: ["SaveBackup", "ConsoleCommands", "ErrorHandler"],
    },
    // SMAPI's own bundled components - "uninstall all" keeps these
    protectedModFolders: ["SaveBackup", "ConsoleCommands", "ErrorHandler"],
    recommendedModIds: [2400, 1915], // SMAPI, Content Patcher
    // verified on device: SMAPI logs land in ~/.config/StardewValley/
    logAdapter: { kind: "smapi", configDirName: "StardewValley" },
  },
  489830: {
    appId: 489830,
    displayName: "Skyrim Special Edition",
    nexusDomain: "skyrimspecialedition", // verified: game id 1704, ~135k mods
    installDirName: "Skyrim Special Edition",
    modsSubdir: "Data",
    installMode: "dataDir",
    // Proton game: Plugins.txt lives inside the compat prefix. The game
    // writes it with a capital P (verified on device) - casing matters on
    // the deck's filesystem even though Wine's lookups are insensitive.
    pluginsTxtSubpath: "Skyrim Special Edition/Plugins.txt",
    moddedSaveWarning: false,
    processName: "SkyrimSE.exe",
    // Skyrim's Steam install script leaves VC++ 14.0 (2017) in the
    // prefix. Every SKSE plugin that links the runtime dynamically then
    // fails to load - 37 of them on a Gate To Sovngarde install, and
    // vcruntime140_1.dll isn't in that redist at all.
    prefixRuntimeFix: true,
    scriptExtenderLog: "Skyrim Special Edition/SKSE/skse64.log",
    // Left empty on purpose: the hunt reads the target address out of the
    // newest crash log. Hardcoding one meant it could only ever chase the
    // crash we already knew about - the moment 19 bad plugins fixed
    // SkyrimSE.exe+01D74A0 on device, a different crash surfaced at
    // +01D8845 and a pinned signature was useless against it.
    crashSignature: "",
    // Engine Fixes patches the memory manager - vanilla Skyrim will not
    // load 1,900 plugins without it. CrashLogger is how the hunt reads
    // its own results, so parking it blinds the search.
    huntKeepDlls: ["EngineFixes.dll", "CrashLogger.dll"],
    inGameLog: "Skyrim Special Edition/Logs/Script/Papyrus.0.log",
    inGameLogIni: "Skyrim Special Edition/Skyrim.ini",
    framework: {
      name: "SKSE64",
      detectFile: "skse64_loader.exe",
      url: "skse.silverlock.org",
      nexusModId: 30379, // verified: "Skyrim Script Extender (SKSE64)" by SKSE Team
      installKind: "copyRoot",
      // The mod page hosts Steam AND GOG builds as MAIN files; the GOG one
      // (higher file_id) refuses to run against the Steam game.
      avoidFileKeywords: ["GOG"],
      // Standard Deck recipe: swap the launcher for the SKSE loader
      launchOptionsTemplate:
        "bash -c 'exec \"$" +
        "{@/SkyrimSELauncher.exe/skse64_loader.exe}\"' -- %command%",
      cleanupPrefixes: ["skse64"],
    },
    companionFiles: {
      // SSE Engine Fixes: "Engine Fixes - Main File" is the SKSE plugin,
      // "Engine Fixes - SKSE64 Preloader" is the d3dx9_42.dll + TBB pair
      // that has to sit beside SkyrimSE.exe. The mod prints a dialog and
      // closes the game when the second is missing (issue #14). From game
      // 1.7.99 the author retires the preloader: "no longer required".
      17230: [{ pattern: "preloader", untilGame: "1.7" }],
    },
    recommendedModIds: [12604, 266], // SkyUI, USSEP - the canon starters
  },
  377160: {
    appId: 377160,
    displayName: "Fallout 4",
    nexusDomain: "fallout4", // verified: game id 1151, ~75k mods
    installDirName: "Fallout 4", // TODO verify on device
    modsSubdir: "Data",
    installMode: "dataDir",
    // Verified: folder is "Fallout4" (no space); starred format like SSE.
    // The game auto-loads Fallout4.esm + DLC - never write them here.
    pluginsTxtSubpath: "Fallout4/Plugins.txt",
    pluginsTxtStyle: "starred",
    moddedSaveWarning: false,
    processName: "Fallout4.exe",
    // Same class as Skyrim: F4SE plugins link the runtime dynamically.
    prefixRuntimeFix: true,
    scriptExtenderLog: "Fallout4/F4SE/f4se.log",
    framework: {
      name: "F4SE",
      detectFile: "f4se_loader.exe",
      url: "f4se.silverlock.org",
      nexusModId: 42147, // verified: "Fallout 4 Script Extender (F4SE)"
      installKind: "copyRoot",
      // Same recipe as SKSE: swap the launcher for the loader.
      // TODO verify on device (extrapolated from the SSE recipe).
      launchOptionsTemplate:
        "bash -c 'exec \"$" +
        "{@/Fallout4Launcher.exe/f4se_loader.exe}\"' -- %command%",
      cleanupPrefixes: ["f4se"],
    },
    recommendedModIds: [4598, 21497], // verified: UFO4P, Mod Configuration Menu
    // Loose files don't load until archive invalidation is enabled.
    setupInis: [
      {
        prefsSubpath: "Fallout4/Fallout4Custom.ini",
        section: "Archive",
        settings: {
          bInvalidateOlderFiles: "1",
          sResourceDataDirsFinal: "",
        },
      },
    ],
  },
  22380: {
    appId: 22380,
    displayName: "Fallout: New Vegas",
    nexusDomain: "newvegas", // verified: game id 130, ~41k mods
    installDirName: "Fallout New Vegas", // verified on device
    modsSubdir: "Data",
    installMode: "dataDir",
    // FNV predates the starred format: a plugin listed in the file IS
    // active (no '*' prefix).
    pluginsTxtSubpath: "FalloutNV/Plugins.txt",
    pluginsTxtStyle: "listed",
    moddedSaveWarning: false,
    processName: "FalloutNV.exe",
    framework: {
      name: "xNVSE",
      detectFile: "nvse_loader.exe",
      url: "github.com/xNVSE/NVSE",
      nexusModId: 67883, // verified live: "New Vegas Script Extender (NVSE xNVSE)"
      installKind: "copyRoot",
      // Same recipe as SKSE/F4SE: swap the launcher for the loader.
      launchOptionsTemplate:
        "bash -c 'exec \"$" +
        "{@/FalloutNVLauncher.exe/nvse_loader.exe}\"' -- %command%",
      // "nvse" matches top-level names only, so xNVSE's own Data/NVSE
      // folder (nvse_config.ini, and Plugins/ where NVSE-plugin mods land)
      // survived every reset - and then got recorded as vanilla by the
      // next baseline, on a game we had just reinstalled from scratch to
      // get a clean one. A prefix containing a slash is treated as an
      // EXACT relative path, never a prefix.
      //
      // Only New Vegas: Skyrim's Data/SKSE and Fallout 4's Data/F4SE do
      // not exist on the test device, so adding them would be a guess
      // about games that currently work.
      cleanupPrefixes: ["nvse", "Data/NVSE"],
    },
    // verified live: NVAC (the domain's top mod) + YUP (51664, 5.3M dl)
    recommendedModIds: [53635, 51664],
    // Loose files don't load until archive invalidation is enabled.
    setupInis: [
      {
        prefsSubpath: "FalloutNV/Fallout.ini",
        section: "Archive",
        settings: {
          bInvalidateOlderFiles: "1",
          SInvalidationFile: "",
        },
      },
    ],
    firstRunNotice: {
      message:
        "Launch the game once first - it creates the config files mods need.",
      goneWhenDocsFile: "My Games/FalloutNV/Fallout.ini",
    },
  },
  2050650: {
    appId: 2050650,
    displayName: "Resident Evil 4",
    nexusDomain: "residentevil42023", // verified: game id 5195
    // Capcom's dir name really has two spaces (verified on device).
    installDirName: "RESIDENT EVIL 4  BIOHAZARD RE4",
    // Pak-patch mods live in the game ROOT with engine-dictated names -
    // there is no mods dir. This path never exists, so the folder
    // scanner stays quiet; rows come from the per-file records instead.
    modsSubdir: "._nexus_mods_unused",
    pakPatchLayout: true,
    moddedSaveWarning: false,
    processName: "re4.exe",
    framework: {
      name: "REFramework",
      detectFile: "dinput8.dll",
      url: "github.com/praydog/REFramework",
      nexusModId: 12, // verified live: 24k endorsements
      installKind: "copyRoot",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dinput8=n,b" %command%',
      cleanupPrefixes: ["dinput8"],
    },
    // verified live 2026-08-05: top non-tool, non-adult content mods
    recommendedModIds: [117, 1479],
  },
  883710: {
    appId: 883710,
    displayName: "Resident Evil 2",
    nexusDomain: "residentevil22019", // verified: game id 2702
    // Two spaces, like RE4's (verified on the Legion 2026-10-25).
    installDirName: "RESIDENT EVIL 2  BIOHAZARD RE2",
    // Same RE Engine layout as RE4: paks take the next patch number
    // (the game ships 001-002 plus empty 003-007, so mods start at 008),
    // natives/ trees load through REFramework's loose file loader.
    modsSubdir: "._nexus_mods_unused",
    pakPatchLayout: true,
    moddedSaveWarning: false,
    processName: "re2.exe",
    // RE2's mods and collections are made for the DX11 edition Steam keeps
    // as a beta since the 2022 ray-tracing update: Improving the Game II
    // and Editor's Cut install only .tex.10 / .mesh.1808312334, which the
    // ray-tracing default never reads (Legion, 2026-10-25). Step 1 and
    // collections switch the game to it; reset puts it back on public.
    steamBeta: {
      name: "dx11_non-rt",
      label: "the DX11 edition mods are made for",
    },
    framework: {
      name: "REFramework",
      detectFile: "dinput8.dll",
      stepNote:
        "Switches the game to the DX11 edition RE2 mods are made for " +
        "(Steam downloads about 24 GB once), then installs REFramework.",
      url: "github.com/praydog/REFramework",
      nexusModId: 1097,
      installKind: "copyRoot",
      // The game runs on the dx11_non-rt beta (steamBeta below), which
      // takes this page's "REFramework (pre Ray Tracing update)" build.
      avoidFileKeywords: ["+pre Ray Tracing"],
      // Every natives/ mod loads through its loose file loader, and
      // collections never list it: Improving the Game II installed 645
      // files that nothing read (Legion, 2026-10-25).
      collectionAlwaysInstalls: true,
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dinput8=n,b" %command%',
      // Its archive is a Fluffy package: modinfo.ini, a screenshot and a
      // revision note land beside the dll and go with it on reset, as do
      // the log, configs and folder it writes on first launch (Legion).
      cleanupPrefixes: [
        "dinput8", "modinfo.ini", "screenshot.png",
        "reframework_revision.txt", "re2_fw_config.txt",
        "re2_framework_log.txt", "ref_ui.ini", "reframework",
      ],
    },
    underConstruction:
      "Resident Evil 2 support is new and has not been played with mods " +
      "on this device yet.",
  },
  22370: {
    appId: 22370,
    displayName: "Fallout 3",
    nexusDomain: "fallout3", // verified: game id 120, ~17k mods
    installDirName: "Fallout 3 goty", // verified on device (GOTY SKU)
    modsSubdir: "Data",
    installMode: "dataDir",
    // FO3 matches FNV: a plugin listed in the file IS active (no '*').
    pluginsTxtSubpath: "Fallout3/Plugins.txt",
    pluginsTxtStyle: "listed",
    moddedSaveWarning: false,
    processName: "Fallout3.exe",
    // NO framework yet: FOSE can't hook the current Steam exe (1.7.0.4)
    // - the community fix (Anniversary Patcher) patches the exe inside
    // the prefix, a future tier. Plain data mods work without it.
    // verified live 2026-08-05: UF3P (85k endorsements) + Fellout (71k),
    // both FOSE-free data mods.
    recommendedModIds: [19122, 2672],
    // The stock launcher froze at the Play screen on device (2026-08-05)
    // BEFORE creating FALLOUT.INI - boot the game exe directly and seed
    // the ini from the game's own defaults.
    launcherBypass: {
      // Runs whichever exe is actually there, decided at launch rather
      // than when this was written.
      //
      // Fallout 3's stock launcher freezes on this device, so the original
      // form of this swapped in Fallout3.exe. Then Fallout Rebirth+ turned
      // out to need FOSE - which only loads when the game is STARTED
      // through fose_loader.exe - and a static substitution would have
      // meant a setting that is right for one collection and wrong for
      // the next. Deciding in the shell means installing or removing FOSE
      // later just works, with no step to re-run and no stored state to
      // go stale.
      // Fallout3.exe, deliberately - NOT fose_loader.exe.
      //
      // Fallout 3's stock launcher freezes on this device, so this swaps in
      // the game exe. When FOSE turned out to be the missing piece of
      // Fallout Rebirth+ I briefly routed this through fose_loader.exe,
      // which was wrong and cost a morning: the Fallout Anniversary Patcher
      // that Step 3 applies "automatically loads FOSE when using
      // Fallout3.exe to start the game", and it also rewrites the binary to
      // downgrade it to 1.7.0.3. FOSE's loader then refuses the exe it does
      // not recognise - "You have an unknown version of Fallout ...
      // CRC = 6E3D50D1" - and closes the game.
      //
      // So the patcher is what loads FOSE here, and this only has to start
      // the game. FOSE still has to BE installed for the patcher to find,
      // which is the part that was actually missing.
      launchOptionsTemplate:
        "bash -c 'exec \"$" +
        "{@/Fallout3Launcher.exe/Fallout3.exe}\"' -- %command%",
      seedIni: {
        sourceRel: "Fallout_default.ini",
        prefsSubpath: "Fallout3/FALLOUT.INI",
      },
    },
    setupInis: [
      {
        // Loose files don't load until archive invalidation is enabled.
        prefsSubpath: "Fallout3/FALLOUT.INI",
        section: "Archive",
        settings: {
          bInvalidateOlderFiles: "1",
          SInvalidationFile: "",
        },
      },
      {
        // FO3 on modern many-core CPUs freezes without the threading
        // caps - the standard community fix, safe on all hardware.
        prefsSubpath: "Fallout3/FALLOUT.INI",
        section: "General",
        settings: {
          bUseThreadedAI: "1",
          iNumHWThreads: "2",
        },
      },
      {
        // Steam Input drives FO3 via synthetic keyboard/mouse (the game
        // lost native gamepad support with GFWL); Gamebryo drops that
        // input when it thinks its window is backgrounded - gamescope
        // focus wobbles make that constant without these.
        prefsSubpath: "Fallout3/FALLOUT.INI",
        section: "Controls",
        settings: {
          "bBackground Mouse": "1",
          "bBackground Keyboard": "1",
        },
      },
      {
        // Intro movies hang under Proton's DirectShow (wine quartz
        // graph stalls decoding them - caught live in the boot log,
        // worse with modded movie replacers). Skipping them boots
        // straight to the menu.
        prefsSubpath: "Fallout3/FALLOUT.INI",
        section: "General",
        settings: {
          SIntroSequence: "",
          SMainMenuMovieIntro: "",
          SCreditsMenuMovie: "",
        },
      },
      {
        // Exclusive fullscreen never PRESENTS under gamescope: the game
        // runs (menu music audible) behind a stuck Steam loading logo.
        // Windowed mode displays - gamescope fullscreens it anyway.
        // Same crash class as Skyrim SE/FO4's display doctor.
        prefsSubpath: "Fallout3/FalloutPrefs.ini",
        section: "Display",
        settings: {
          "bFull Screen": "0",
        },
      },
    ],
    firstRunNotice: {
      message:
        "Boot the game to the main menu once before installing mods - it "
        + "finishes first-run setup and proves the launch fix works. Note: "
        + "mods requiring FOSE aren't supported yet.",
      // The game writes this on every real boot (FALLOUT.INI can't be
      // the marker anymore - Step 1 seeds it).
      goneWhenDocsFile: "My Games/Fallout3/RendererInfo.txt",
    },
    // Exe patchers the FO3 scene depends on, runnable in the prefix.
    // Order matters: the Anniversary Patcher rewrites Fallout3.exe;
    // the ESM Patcher then repairs the master files UF3P requires.
    prefixTools: [
      {
        name: "Fallout Anniversary Patcher",
        nexusModId: 24913, // verified live: MAIN v1.1
        // The patcher writes Fallout3_backup.exe before replacing the exe,
        // which is what lets a reset genuinely undo it.
        restoreOnReset: ["Fallout3_backup.exe", "Fallout3.exe"],
        description:
          "Patches the game exe: 4GB memory, crash fixes, and FOSE "
          + "support - the community's standard stability fix.",
        exeHint: "patcher",
        avoidFileKeywords: ["ttw", "downgrader"],
        verifyChangedFiles: ["Fallout3.exe"],
        timeoutSec: 120,
      },
      {
        name: "Unofficial Fallout 3 ESM Patcher",
        nexusModId: 25717,
        // A GUI installer asking for two destination paths. Nothing here
        // can drive it, and it is an optimisation patch rather than
        // something the game needs to start - so it is offered as an
        // optional manual job instead of a step that can never complete.
        needsDesktopMode: true, // verified live: paired EN/FR mains - avoid FR
        description:
          "Repairs errors inside the game's own master files - required "
          + "by the Updated Unofficial Fallout 3 Patch.",
        exeHint: "patcher",
        avoidFileKeywords: ["non officiel", "guide"],
        verifyChangedFiles: [
          "Data/Fallout3.esm",
          "Data/Anchorage.esm",
          "Data/ThePitt.esm",
          "Data/BrokenSteel.esm",
          "Data/PointLookout.esm",
          "Data/Zeta.esm",
        ],
        timeoutSec: 300,
      },
    ],
    // Bethesda's GFWL-removal update (2021) took the native 360-pad
    // support with it - the game can ONLY be driven by keyboard/mouse,
    // so Steam Input must be enabled to translate the controller.
    controllerNotice:
      "Fallout 3's controller support is broken since GFWL was removed. "
      + "In the layout screen: 1) set 'Steam Input' to ENABLED for your "
      + "controller, 2) use TEMPLATES → 'Gamepad' (verified working on "
      + "device). Avoid community layouts - this game's popular ones are "
      + "legacy configs that show BLANK in today's Steam. Quirk: the "
      + "layout sometimes drops after a game restart - re-apply it.",
  },
  1030300: {
    appId: 1030300,
    displayName: "Hollow Knight: Silksong",
    nexusDomain: "hollowknightsilksong", // verified: game id 8136
    installDirName: "Hollow Knight Silksong",
    // BepInEx convention: plugin dlls in per-mod folders
    modsSubdir: "BepInEx/plugins",
    moddedSaveWarning: false,
    processName: "Hollow Knight Silksong", // TODO verify comm under Proton
    framework: {
      name: "BepInEx",
      detectFile: "winhttp.dll",
      url: "docs.bepinex.dev",
      // verified: "BepInEx 5 with Configuration Manager" on Nexus
      nexusModId: 26,
      aliasModIds: [26, 986], // the newer re-upload counts too
      installKind: "copyRoot",
      // Proton needs the loader dll preferred over the builtin
      launchOptionsTemplate: 'WINEDLLOVERRIDES="winhttp=n,b" %command%',
      // copyRoot files carry no manifest, so these prefixes ARE the
      // manifest a reset removes by. Found by the guard test written for
      // Palworld's identical gap - Silksong is on the roadmap rather than
      // supported, so nobody had reset it yet.
      cleanupPrefixes: [
        "winhttp.dll",
        "BepInEx",
        "doorstop_config.ini",
        "changelog.txt",
      ],
    },
    // Steam installs the native Linux build by default, which BepInEx's
    // winhttp injection can't hook (verified on device) - mods need the
    // Windows build under Proton.
    protonRequired: {
      nativeMarker: "UnityPlayer.so",
      tool: "proton_experimental",
    },
  },
  892970: {
    appId: 892970,
    displayName: "Valheim",
    nexusDomain: "valheim", // verified against the Nexus API: game id 3667
    // Verified on the Legion 2026-09-25: steamapps/common/Valheim holds the
    // NATIVE Linux build (valheim.x86_64, UnityPlayer.so) and nothing else
    // but steam_appid.txt and two libdecor libraries.
    installDirName: "Valheim",
    modsSubdir: "BepInEx/plugins",
    moddedSaveWarning: false,
    processName: "valheim.x86_64",
    framework: {
      name: "BepInEx",
      // Native, unlike Silksong and Subnautica, and deliberately so. The
      // community pack ships a Linux loader of its own (libdoorstop_x64.so,
      // started by start_game_bepinex.sh, which its readme gives as THE
      // Linux setup), so there is no need to force the Windows build.
      // Forcing it would also move the saves: the native build keeps
      // characters and worlds in ~/.config/unity3d/IronGate/Valheim, the
      // Windows one inside a Proton prefix, and a player switched over
      // would find their characters gone.
      detectFile: "start_game_bepinex.sh",
      url: "thunderstore.io/c/valheim/p/denikson/BepInExPack_Valheim",
      // BepInExPack_Valheim, the pack the community maintains for this
      // game (Azumatt, Vapok, Margmas), re-uploaded to Nexus. Its archive
      // was downloaded and read: a Thunderstore package, the payload in
      // BepInExPack_Valheim/ beside manifest.json, icon.png and the readme.
      nexusModId: 3605,
      installKind: "copyRoot",
      launchOptionsTemplate: '"{install_path}/start_game_bepinex.sh" %command%',
      // Every top-level name in the pack's payload. None exist in a vanilla
      // install. steam_appid.txt DOES (the game ships it), which is why this
      // list is not Subnautica's.
      cleanupPrefixes: [
        "BepInEx",
        "doorstop_libs",
        "doorstop_config.ini",
        ".doorstop_version",
        "start_game_bepinex.sh",
        "start_server_bepinex.sh",
        "winhttp.dll",
        "changelog.txt",
      ],
    },
    // The pack, then Jotunn: the library a large share of Valheim mods
    // are built on, and the top trending mod on the site.
    recommendedModIds: [3605, 1138],
    // Out of construction 2026-09-26, after sessions on the Legion Go 2:
    // BepInEx Step 1 and 2, single mods, "Valheim Collection" and "Valheim
    // Enhanced" (the latter reset and installed fresh, six mods going in
    // off by the auto-off list), played with interaction, hotbar and
    // crafting working. BepInEx's log is read after each session.
  },
  1174180: {
    appId: 1174180,
    displayName: "Red Dead Redemption 2",
    nexusDomain: "reddeadredemption2", // verified against the Nexus API: game id 3024
    // Verified on the Legion 2026-09-26: the Windows build under Proton
    // (RDR2.exe, PlayRDR2.exe), prefix at compatdata/1174180. The first
    // launch installs the Rockstar Launcher and needs a sign-in, which
    // only the player can do.
    installDirName: "Red Dead Redemption 2",
    // Mods land beside RDR2.exe as exact-file records (the backend routes
    // by game: _route_rdr2_payload). Nothing lives in a mods folder, so
    // the folder scan points at one that never exists, like Elden Ring's.
    modsSubdir: "._nexus_mods_unused",
    moddedSaveWarning: false,
    processName: "RDR2.exe",
    // Both halves of the loader are MAIN files on ONE Nexus page,
    // ScriptHookRDR2 V2 (1472, kepmehz): "Mod Loader" is dinput8.dll, the
    // ASI loader, and "ScriptHookRDR2 V2" is the script hook itself. Its
    // page: "copy dinput8.dll and ScriptHookRDR2.dll into your RDR2 Game
    // Directory". avoidFileKeywords picks each one's file apart.
    framework: {
      name: "ScriptHookRDR2",
      detectFile: "ScriptHookRDR2.dll",
      url: "nexusmods.com/reddeadredemption2/mods/1472",
      nexusModId: 1472,
      avoidFileKeywords: ["Mod Loader"],
      installKind: "copyRoot",
      // Under Proton, Wine prefers its own dinput8 unless told otherwise,
      // so without this the loader never loads, and with it off the game
      // runs clean. That is what makes the panel's mod-loader switch the
      // way to play Red Dead Online safely.
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dinput8=n,b" %command%',
      // RDR2 collections never list 1472 (Ultimate RDR 2 - Essentials:
      // nine .asi and LML mods, no loader), so a collection after a reset
      // left every mod inert.
      collectionAlwaysInstalls: true,
      // Plus what the hook writes while the game runs (its config and log)
      // and the scripts/ folder ScriptHook .NET mods live in: a reset on
      // the Legion left all of those behind.
      cleanupPrefixes: [
        "ScriptHookRDR2.dll",
        "sdk",
        "ScriptHookConfig.ini",
        "ScriptHookRDR2.log",
        "scripts",
      ],
    },
    extraFrameworks: [
      {
        name: "ASI Loader",
        detectFile: "dinput8.dll",
        url: "nexusmods.com/reddeadredemption2/mods/1472",
        nexusModId: 1472,
        avoidFileKeywords: ["ScriptHook"],
        installKind: "copyRoot",
        // Every .asi mod and Lenny's Mod Loader itself load through it.
        collectionAlwaysInstalls: true,
        cleanupPrefixes: ["dinput8.dll", "asiloader.log"],
      },
    ],
    recommendedModIds: [1472],
    // A third of RDR2's top 20 mods need Lenny's Mod Loader (read from
    // their Nexus requirements, 2026-09-26). Its own zip (beta 11 read on
    // this laptop): ModLoader/ holds vfs.asi, three dlls, lml.ini and an
    // empty lml/, "_PLACE ALL THIS IN THE GAME ROOT"; ModManager/ is a
    // Windows app the plugin replaces, and the rest are examples.
    userTools: [
      {
        name: "Lenny's Mod Loader",
        detectFile: "vfs.asi",
        url: "https://www.rdr2mods.com/downloads/rdr2/tools/76-lennys-mod-loader-rdr/",
        zipMarker: "ModLoader/vfs.asi",
        zipSubdir: "ModLoader",
        cleanupPrefixes: [
          "vfs.asi",
          // The name the plugin gives it so it loads first (ASI_LOAD_FIRST).
          "!!!vfs.asi",
          "ModManager.Core.dll",
          "ModManager.NativeInterop.dll",
          "NLog.dll",
          "lml.ini",
          "lml",
          // Its logs, written in the game folder while it runs.
          "vfs.log",
          "ModManager.log",
        ],
        why:
          "Many popular mods need it, and it is not on Nexus Mods, so it " +
          "comes from your own download.",
      },
    ],
    // Out of construction 2026-10-08: RedemptiVizion 6.0 (225 files) passed
    // a reset, a clean install and a played boot on the Legion.
    // One line: the QAM is narrow, and the Lenny's Mod Loader step already
    // says where its download goes.
    gameNote: "Story Mode only. Turn the mod loader off before Red Dead Online.",
  },
  595520: {
    appId: 595520,
    displayName: "Final Fantasy XII: The Zodiac Age",
    nexusDomain: "finalfantasy12", // verified: game id 2304
    // Windows build under Proton; exe in x64/ beside the loader's files.
    installDirName: "FINAL FANTASY XII THE ZODIAC AGE",
    // Routed by game (_route_ff12_payload) into mods/deploy/ff12data and
    // x64/, recorded file by file like KCD, so this folder is never used.
    modsSubdir: "._nexus_mods_unused",
    moddedSaveWarning: false,
    processName: "FFXII_TZA.exe",
    // The External File Loader (170) is a dinput8.dll module loader plus
    // the module that reads loose files instead of the VBF. Its archive is
    // a FOMOD (dinput8 or dxgi, and a Windows launcher), so it goes through
    // the router, which takes x64/ and the dinput8 proxy and leaves the rest.
    framework: {
      name: "FF12 External File Loader",
      detectFile: "x64/modules/ff12-file-loader.dll",
      url: "nexusmods.com/finalfantasy12/mods/170",
      nexusModId: 170,
      installAsMod: true,
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dinput8=n,b" %command%',
      collectionAlwaysInstalls: true,
      // Pinned with the Lua Loader: the two are released as a matched pair.
      collectionPinsVersion: true,
      // Its files are on its install record; the log it writes at runtime
      // is not, and a reset to vanilla should not leave it behind.
      cleanupPrefixes: ["x64/hook.log"],
    },
    extraFrameworks: [
      {
        // Lua scripts (every Insurgent's mod) run through this module.
        name: "FF12 LUA Loader",
        detectFile: "x64/modules/ff12-lua-loader.dll",
        url: "nexusmods.com/finalfantasy12/mods/171",
        nexusModId: 171,
        installAsMod: true,
        // 2.x made for-loop variables read-only; collections pin the 1.9
        // build their scripts were written for.
        collectionPinsVersion: true,
      },
    ],
    // Both loaders want the x64 VC++ 2017+ runtime in the prefix.
    prefixRuntimeFix: true,
    underConstruction:
      "Final Fantasy XII support is new and has not been played with mods " +
      "on this device yet.",
  },
  379430: {
    appId: 379430,
    displayName: "Kingdom Come: Deliverance",
    nexusDomain: "kingdomcomedeliverance", // verified against the Nexus API: game id 2298
    // Verified on the Legion 2026-10-08: the Windows build under Proton,
    // Bin/Win64/KingdomCome.exe, no Mods folder until a mod creates it.
    installDirName: "KingdomComeDeliverance",
    // Mods land as Mods/<name>/... exact-file records (the backend routes
    // by game: _route_kcd_payload), so the folder scan points at nothing,
    // like RDR2's.
    modsSubdir: "._nexus_mods_unused",
    moddedSaveWarning: false,
    processName: "KingdomCome.exe",
    // Out of construction 2026-10-10: the top 10 mods and top 3 collections
    // installed and loaded in game on the Legion; Unlimited Saving (A/B),
    // Unlimited Weight and SimpleHUD seen working; Michael played it.
  },
  1771300: {
    appId: 1771300,
    displayName: "Kingdom Come: Deliverance II",
    nexusDomain: "kingdomcomedeliverance2", // verified against the Nexus API: game id 7286
    // Steam's install folder for 1771300, verified on the Legion
    // 2026-10-10 (exe Bin/Win64MasterMasterSteamPGO/KingdomCome.exe).
    installDirName: "KingdomComeDeliverance2",
    // Mods are packed exactly like KCD1's (the top 40 on Nexus, 2026-10-10):
    // routed by game into mods/<name>/ as exact-file records, like KCD1.
    modsSubdir: "._nexus_mods_unused",
    moddedSaveWarning: false,
    processName: "KingdomCome.exe",
    // LuaDB (kcd2db) is the script library some mods need (KCDUtils and
    // the ENHANCED weather overhaul in Henry From Skalitz). Its archive,
    // read on the Legion 2026-10-10, is kcd2db.asi plus dinput8.dll, an ASI
    // loader: native code for beside the exe, which Wine only loads with
    // the dinput8 override, like RDR2's. Installed when a collection pins
    // it or from Step 1; most KCD2 mods do not need it, so not always.
    framework: {
      name: "LuaDB",
      detectFile: "Bin/Win64MasterMasterSteamPGO/kcd2db.asi",
      stepNote:
        "Only some mods need LuaDB, and collections that need it install " +
        "it for you.",
      url: "nexusmods.com/kingdomcomedeliverance2/mods/1523",
      nexusModId: 1523,
      installKind: "copyRoot",
      installSubdir: "Bin/Win64MasterMasterSteamPGO",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dinput8=n,b" %command%',
      // copyRoot keeps no manifest, so these prefixes ARE the manifest.
      cleanupPrefixes: [
        "Bin/Win64MasterMasterSteamPGO/kcd2db.asi",
        "Bin/Win64MasterMasterSteamPGO/dinput8.dll",
      ],
    },
    // Out of construction 2026-10-25 (v1.21.40): top 12 mods and the top 3
    // collections installed through the UI, loaded and played from a save.
  },
  1623730: {
    appId: 1623730,
    displayName: "Palworld",
    nexusDomain: "palworld", // verified: game id 6063
    installDirName: "Palworld",
    // UE5 pak drop-ins auto-load from ~mods; the folder doesn't ship with
    // the game (our installer creates it).
    modsSubdir: "Pal/Content/Paks/~mods", // TODO verify subfolder pak mounting
    moddedSaveWarning: false,
    processName: "Palworld-Win64-Shipping.exe",
    // Script mods (the biggest ones) need UE4SS. The fork this pointed at
    // originally (3405) went dark - its file list 403s - and the living
    // build is 2237 "UE4SS Experimental (Palworld)", which is also the
    // exact build PalSchema's requirements name. Archive verified
    // (2026-08-28): game-root-relative, Pal/Binaries/Win64/dwmapi.dll +
    // ue4ss/ baked in - so no installSubdir, unlike the old fork. Its
    // shipped mods.txt already has BPModLoaderMod, BPML_GenericFunctions
    // and Keybinds on and the console/cheat mods off, which is the exact
    // state PalSchema's docs require.
    framework: {
      name: "UE4SS",
      detectFile: "Pal/Binaries/Win64/dwmapi.dll",
      url: "docs.ue4ss.com",
      nexusModId: 2237,
      // Mods requirement-link any of the UE4SS uploads interchangeably,
      // including the dead fork and the generic 2034 upload.
      aliasModIds: [2237, 3405, 3035, 1121, 2034],
      installKind: "copyRoot",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dwmapi=n,b" %command%',
      // Reset has to undo Step 1 or the panel keeps claiming UE4SS is
      // installed and Step 1 cannot honestly be redone. copyRoot files
      // have no manifest, so the prefixes ARE the manifest. ue4ss/ holds
      // the loader's own Mods dir, which is where PalSchema and every
      // Lua mod live - removing it removes them, which is the point of a
      // reset to vanilla.
      cleanupPrefixes: [
        "Pal/Binaries/Win64/dwmapi.dll",
        "Pal/Binaries/Win64/ue4ss",
      ],
    },
    extraFrameworks: [
      {
        // PalSchema (Okaetsu): the json-based framework half the current
        // top mods target. A UE4SS C++ mod: the archive is a PalSchema/
        // folder (dlls/main.dll + enabled.txt, verified 2026-08-28) that
        // lives under ue4ss/Mods.
        name: "PalSchema",
        detectFile: "Pal/Binaries/Win64/ue4ss/Mods/PalSchema/dlls/main.dll",
        url: "okaetsu.github.io/PalSchema",
        nexusModId: 2361,
        installKind: "copyRoot",
        installSubdir: "Pal/Binaries/Win64/ue4ss/Mods",
        // Listed even though UE4SS's own prefix already covers it: the
        // two are installed and removed independently, and a reset that
        // only removed PalSchema must still take it away cleanly.
        cleanupPrefixes: ["Pal/Binaries/Win64/ue4ss/Mods/PalSchema"],
      },
    ],
    ue4ss: {
      modsSubdir: "Pal/Binaries/Win64/ue4ss/Mods",
      logicModsSubdir: "Pal/Content/Paks/LogicMods",
    },
    // PalSchema mods are folders of json under the framework's own mods
    // dir, a completely different place from pak mods and UE4SS Lua mods.
    palSchema: {
      modsSubdir: "Pal/Binaries/Win64/ue4ss/Mods/PalSchema/mods",
    },
  },
  261550: {
    appId: 261550,
    displayName: "Mount & Blade II: Bannerlord",
    nexusDomain: "mountandblade2bannerlord", // verified: game id 3174
    installDirName: "Mount & Blade II Bannerlord", // verified on device
    modsSubdir: "Modules",
    moddedSaveWarning: false,
    processName: "Bannerlord.exe",
    // BLSE is Bannerlord's script extender: current ButterLib/MCM declare
    // a dependency on its assembly resolver, and its LauncherEx replaces
    // the TaleWorlds launcher (and quiets its version-metadata alarms).
    // Archive verified: bin/Win64_Shipping_Client + Gaming.Desktop variant
    // at root -> copyRoot merges into the game root (no-flatten rule keys
    // off the detect file's "bin/" component).
    // BLSE, made to work under Proton on 2026-08-19 after a month of looking
    // impossible. The whole story is in main.py next to BLSE_LAUNCH_SCRIPT;
    // the short version:
    //
    //   - All three BLSE entry points die under wine-mono with a
    //     TypeLoadException for 0Harmony, because Mono resolves the field
    //     type eagerly, before BLSE's own assembly resolver exists.
    //   - MONO_PATH pointed at the Harmony MODULE's bin dir fixes it, and
    //     because the assembly then loads from the path the Harmony module
    //     expects, the "loaded from another location" warning never fires.
    //   - Delivered via a backend-written script at a no-space path, because
    //     decky-launch-options mangles quoted env assignments and the game
    //     path has spaces. The script swaps the exe AND sets MONO_PATH, and
    //     falls back to a vanilla boot if Harmony or BLSE is missing - a
    //     missing dependency must never produce an unbootable game.
    //
    // {blse_script} is substituted from game_status, which also (re)writes
    // the script, so the options never point at a file that does not exist.
    framework: {
      name: "BLSE",
      detectFile: "bin/Win64_Shipping_Client/Bannerlord.BLSE.Launcher.exe",
      url: "nexusmods.com/mountandblade2bannerlord/mods/1",
      nexusModId: 1, // verified: "Bannerlord Software Extender (BLSE)"
      installKind: "copyRoot",
      // Eight files, no manifest: the * globs that one folder for that stem,
      // so reset removes them all (Step 1 miscounted after reset without it).
      cleanupPrefixes: ["bin/Win64_Shipping_Client/Bannerlord.BLSE.*"],
      launchOptionsTemplate: "{blse_script} %command%",
    },
    extraFrameworks: [
      {
        // BLSE cannot run without Harmony - it is a declared requirement on
        // Nexus, and BLSE's own exception handler is built on it, so without
        // 0Harmony.dll it dies inside its error handler with no log at all.
        name: "Harmony",
        detectFile: "Modules/Bannerlord.Harmony/SubModule.xml",
        url: "nexusmods.com/mountandblade2bannerlord/mods/2006",
        nexusModId: 2006, // verified: "Harmony", v2.4.2.248 (2026-07-21)
        installKind: "copyRoot",
        cleanupPrefixes: ["Modules/Bannerlord.Harmony"],
      },
    ],
    // Modules activate via the launcher's XML (Vortex manages the same
    // file). Created by the launcher on first run - activation is
    // best-effort until then; the launcher also auto-detects modules.
    launcherXmlSubpath: "Mount and Blade II Bannerlord/Configs/LauncherData.xml",
    firstRunNotice: {
      message:
        "First time? Launch the game once before installing mods - its launcher creates the file that activates them.",
      goneWhenDocsFile:
        "Mount and Blade II Bannerlord/Configs/LauncherData.xml",
    },
    // The game's own modules live in Modules/ too - never list or touch.
    protectedModFolders: [
      // verified on device - the full official set for 1.2
      "Native",
      "SandBoxCore",
      "CustomBattle",
      "SandBox",
      "StoryMode",
      "Multiplayer",
      "BirthAndDeath",
      "FastMode",
    ],
    recommendedModIds: [612, 2018], // verified: Mod Configuration Menu (61k endo), ButterLib
  },
  292030: {
    appId: 292030,
    displayName: "The Witcher 3",
    nexusDomain: "witcher3", // verified: game id 952, ~8.8k mods
    installDirName: "The Witcher 3", // TODO verify on device
    modsSubdir: "mods",
    witcherLayout: true,
    moddedSaveWarning: false,
    processName: "witcher3.exe",
    // Next-gen loads everything in mods/ automatically - no framework,
    // no launch options. Script-conflicting mods are refused at install
    // (Script Merger is Windows-only); menu XMLs are registered in both
    // dx11/dx12 filelists per the next-gen requirement.
  },
  1245620: {
    appId: 1245620,
    displayName: "Elden Ring",
    nexusDomain: "eldenring", // verified: game id 4333, ~7.3k mods
    installDirName: "ELDEN RING",
    // me3 mods never touch the game folder - they live under the
    // plugin's runtime dir and are activated by a generated .me3
    // profile. This path is never created; the mod list comes from the
    // install records, like RE4's pak tier.
    modsSubdir: "._nexus_mods_unused",
    installMode: "me3",
    me3: {
      gameExe: "Game/eldenring.exe",
      headlineMod: "Seamless Co-op",
      // Elden Mod Loader: other mods are loaded BY it, and it has booted
      // on every build tested.
      loaderModIds: [117],
    },
    // me3's profile redirects the modded session to its own save file,
    // so vanilla characters are safe without our save-profile machinery.
    moddedSaveWarning: false,
    processName: "eldenring.exe",
    recommendedModIds: [510], // verified: Seamless Co-op (LukeYui)
  },
  1091500: {
    appId: 1091500,
    displayName: "Cyberpunk 2077",
    nexusDomain: "cyberpunk2077", // verified: game id 3333
    installDirName: "Cyberpunk 2077",
    // Verified on device: mods land in five places, and reset only ever
    // looked at archive/pc/mod.
    modWriteDirs: [
      "r6/scripts",
      "r6/tweaks",
      "red4ext/plugins",
      "bin/x64/plugins",
    ],
    modsSubdir: "archive/pc/mod",
    // Framework + archive tiers: payloads route by their game-root
    // prefix (bin/red4ext/r6/engine/archive); bare .archive files still
    // go flat into archive/pc/mod. All framework shapes verified by
    // downloading each archive (2026-08-04).
    cp77Layout: true,
    prefixRuntimeFix: true,
    moddedSaveWarning: false,
    processName: "Cyberpunk2077.exe",
    // The game's own compiler, and the only thing here that is evidence
    // rather than inference. Welcome to Night City omits seven mods their
    // pages call required, boots, and compiles clean - so the health check
    // asks this before calling any of them a fault.
    logAdapter: { kind: "redscript" },
    // REDlauncher stands between "Launch" here and the game starting.
    ownLauncher: true,
    // Measured on device, 2026-08-14, across six collections: at roughly
    // 270 tracked mods the grey screen after Play ran about two minutes,
    // while earlier, smaller collections barely paused. Cyberpunk pays a
    // per-archive startup cost (ArchiveXL and TweakXL both process at
    // load) that Bethesda games do not - New Vegas at 1,954 mods starts
    // faster than this at 270 - so the default 400 never fired here on a
    // setup that plainly needed it. 150 is an estimate from two points on
    // the curve, not a measurement of the knee.
    longWaitAtMods: 150,
    framework: {
      name: "Cyber Engine Tweaks",
      // Verified on device 2026-08-14. Exact paths, never prefixes:
      // "bin" as a prefix would delete the game.
      cleanupPrefixes: ["bin/x64/plugins", "bin/x64/version.dll"],
      // CET hooks via its own version.dll; RED4ext via winmm.dll -
      // Proton needs both preferred over Wine's builtins. redscript
      // needs no override (the game invokes its compiler natively).
      detectFile: "bin/x64/plugins/cyber_engine_tweaks.asi",
      url: "wiki.redmodding.org/cyber-engine-tweaks",
      nexusModId: 107, // verified live: 17.4M downloads
      installKind: "copyRoot",
      launchOptionsTemplate:
        'WINEDLLOVERRIDES="version=n,b;winmm=n,b" %command%',
    },
    extraFrameworks: [
      {
        name: "RED4ext",
        cleanupPrefixes: ["red4ext", "bin/x64/winmm.dll"],
        detectFile: "red4ext/RED4ext.dll",
        url: "docs.red4ext.com",
        nexusModId: 2380, // verified live
        installKind: "copyRoot",
      },
      {
        name: "ArchiveXL",
        // Inside RED4ext's tree, declared anyway so reset does not
        // depend on which loader is removed first.
        cleanupPrefixes: ["red4ext/plugins/ArchiveXL"],
        detectFile: "red4ext/plugins/ArchiveXL/ArchiveXL.dll",
        url: "github.com/psiberx/cp2077-archive-xl",
        nexusModId: 4198, // verified live
        installKind: "copyRoot",
      },
      {
        name: "TweakXL",
        cleanupPrefixes: ["red4ext/plugins/TweakXL"],
        detectFile: "red4ext/plugins/TweakXL/TweakXL.dll",
        url: "github.com/psiberx/cp2077-tweak-xl",
        nexusModId: 4197, // verified live
        installKind: "copyRoot",
      },
      {
        name: "redscript",
        // engine/tools only. r6/ and engine/ are vanilla and
        // r6/scripts holds other mods' scripts, so neither is claimed.
        cleanupPrefixes: ["engine/tools"],
        detectFile: "engine/tools/scc.exe",
        url: "github.com/jac3km4/redscript",
        nexusModId: 1511, // verified live
        installKind: "copyRoot",
      },
      {
        // The fifth loader, and it was missing entirely until issue #28.
        // Codeware is what redscript and CET mods call for anything the
        // base game does not expose, so a great many mods need it - and
        // because nothing here knew it existed, Step 1 never offered it
        // and every mod that required it read as "needs installing" even
        // with it on disk. Last, because it loads through RED4ext and
        // compiles against redscript.
        name: "Codeware",
        cleanupPrefixes: ["red4ext/plugins/Codeware"],
        detectFile: "red4ext/plugins/Codeware/Codeware.dll",
        url: "github.com/psiberx/cp2077-codeware",
        nexusModId: 7780, // verified live: psiberx, 98k endorsements
        installKind: "copyRoot",
      },
    ],
  },
  553850: {
    appId: 553850,
    displayName: "Helldivers 2",
    nexusDomain: "helldivers2", // verified: ~16k mods, HD2ModManager top
    installDirName: "Helldivers 2", // verified on device
    // Mods are numbered patch files overlaid on hash-named archives, flat
    // in data/. No folders, no loader, nothing executable.
    modsSubdir: "data",
    hd2Layout: true,
    // The two most-endorsed "mods" for this game are Windows mod managers
    // (HD2ModManager and Arsenal). They would headline the hero band on a
    // device that cannot run either. Michael: "it appears in the hero mods
    // and obviously wont work well on steamos in big picture mode."
    heroExcludeModIds: [109, 4664],
    // ReShade packages install beside the exe. Proton's builtin dxgi wins
    // unless overridden - same mechanism as the winhttp/dinput8 loaders.
    // The install carries an anti-cheat warning: injection is a different
    // category from the asset swaps GameGuard is known to tolerate.
    reshade: {
      subdir: "bin",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dxgi=n,b" %command%',
    },
    // The under-construction banner lived here for one build. Michael:
    // "Remove the under construction bit please as it takes up way too
    // much space and I am hopeful this will work as more updated mods get
    // added." The field stays available for future rough edges.
    moddedSaveWarning: false, // progression is server-side
    processName: "helldivers2.exe", // verified on device
    // The anti-cheat question, asked BEFORE this config existed. HD2 ships
    // GameGuard (bin/GameGuard on device) and is online-only. Per mod
    // authors in the beta channel: it does not act on cosmetic file swaps,
    // and the developers' stated concern is currency cheating. Everything
    // this tier installs is an asset swap - no code, no injection. The
    // FromSoft never-online rule cannot apply to a game with no offline
    // mode, so the honest posture is: cosmetic swaps only, said plainly.
    // ROADMAP until installed, booted and played on hardware.
  },
  1237950: {
    appId: 1237950,
    displayName: "STAR WARS Battlefront II",
    nexusDomain: "starwarsbattlefront22017", // verified: ~9.7k mods
    installDirName: "STAR WARS Battlefront II", // verified on device
    // Nothing is installed INTO the game's data folder: mods are compiled
    // into ModData and the game is pointed at that. modsSubdir is only here
    // because the shared status call wants a path that exists.
    modsSubdir: "Data",
    frostbite: true,
    installMode: "frosty",
    // BetterSabers is the most endorsed mod for this game, and its archive
    // holds one file: BetterSabersPlugin.dll. It extends the desktop Frosty
    // Mod Manager's own interface, so there is nothing in it for the game and
    // no version of it can run in Gaming Mode. Keeping it out of the hero
    // rails stops us showcasing something we then refuse; search still finds
    // it, badged, and the install-time refusal names what it actually is.
    heroExcludeModIds: [16],
    incompatibleMods: {
      16: "This is a plugin for the desktop Frosty Mod Manager app, not a mod for the game. There is nothing in it to install on a Steam Deck.",
    },
    moddedSaveWarning: false, // progression is server-side
    processName: "starwarsbattlefrontii.exe", // verified on device
    // Not a Nexus mod: our own build of FrostyCli, because the upstream tool
    // could not do this at all until we implemented the bundle format and
    // fixed four data-corruption bugs in it.
    framework: {
      name: "Mod compiler",
      detectFile: "",
      url: "github.com/RedRanger14/decky-nexus",
      nexusModId: 0,
      installKind: "copyRoot",
    },
  },
  1716740: {
    appId: 1716740,
    displayName: "Starfield",
    // Verified on device: get_mods('starfield', ...) returned real results
    // (12130 mods) and install_mod resolved SFSE's real page on it.
    nexusDomain: "starfield",
    // Verified on device 2026-09-08 (game status log): install path really
    // is steamapps/common/Starfield.
    installDirName: "Starfield",
    // Verified on device: game status logged mods_dir_exists=True here.
    modsSubdir: "Data",
    installMode: "dataDir",
    // Bethesda-standard layout, same as SSE/FO4 - TODO verify Starfield
    // actually writes Plugins.txt here without extra config. Community
    // history on this game is that plugin activation sometimes needs an
    // ini-based workaround (StarfieldCustom.ini file-selection entries)
    // rather than reading Plugins.txt directly like SSE/FO4 do; this has
    // not been confirmed on this device and may need a follow-up fix.
    pluginsTxtSubpath: "Starfield/Plugins.txt",
    pluginsTxtStyle: "starred",
    moddedSaveWarning: false,
    // Verified on device: `ps -o comm` on the running game reported exactly
    // "Starfield.exe", untruncated.
    processName: "Starfield.exe",
    // Every other Bethesda-Steam game on this list needed this (ancient
    // CRT left by Steam's install script breaks dynamically-linked script
    // extender plugins) - carried over on the same assumption, unverified
    // for Starfield specifically.
    prefixRuntimeFix: true,
    framework: {
      name: "SFSE",
      // Verified on device: this is really what SFSE's archive ships
      // ("<prefix>_loader.exe", same as SKSE64/F4SE/xNVSE, all from the
      // same silverlock.org author) - `ps aux` showed Steam launching it
      // (AppId=1716740 -- .../sfse_loader.exe) and SFSE's own "Address
      // Library" dialog came up, proving it actually ran under Proton.
      detectFile: "sfse_loader.exe",
      url: "sfse.silverlock.org",
      // Verified on device 2026-09-08: install_mod's own log line for a
      // real Nexus download - "starfield/106 file 67782 ('Starfield
      // Script Extender (SFSE)' v'0.2.21')" - straight from trying to
      // install SFSE off its mod page before this was set (Matt: "the
      // button cannot be clicked... If I try to install SFSE from the
      // mod list, it errors out"). That attempt failed correctly - a
      // bare loader.exe archive routes through install_mod's generic
      // Data-folder installer and gets refused as a "PC modding tool",
      // same as SKSE64/F4SE would if installed that way. Framework
      // installs are supposed to go through install_framework's copyRoot
      // path instead (the Step 1 button), which nexusModId is what
      // enables - it was left blank on purpose until the real id was
      // known rather than guessed.
      nexusModId: 106,
      installKind: "copyRoot",
      // Verified on device: Starfield has no separate *Launcher.exe the way
      // SSE/FO4 do, so the swap targets the game exe directly - confirmed
      // by `ps aux`, which showed Proton launching sfse_loader.exe for
      // AppId 1716740 instead of Starfield.exe, and the game itself came up
      // (Starfield.exe running as a child process) with SFSE's dialog on
      // top of it.
      launchOptionsTemplate:
        "bash -c 'exec \"$" +
        "{@/Starfield.exe/sfse_loader.exe}\"' -- %command%",
      // Verified on device: SFSE's archive drops sfse_loader.exe,
      // sfse_1_16_244.dll, sfse_readme.txt and sfse_whatsnew.txt at the
      // game root (all "sfse"-prefixed, covered by the bare prefix below)
      // plus Data/SFSE (its plugins folder, listed explicitly the same way
      // New Vegas lists Data/NVSE - a bare "sfse" prefix is top-level-only
      // and would never reach it). It also drops a top-level src/ folder
      // holding its own source tarball; left uncleaned deliberately - "src"
      // is too generic a prefix to trust broadly, and stray source tarballs
      // left behind by a reset are clutter, not a functional problem.
      cleanupPrefixes: ["sfse", "Data/SFSE"],
    },
    // TODO verify: Starfield shares FO4's engine lineage, so loose files
    // are assumed to need the same archive-invalidation block - unconfirmed
    // for this game.
    setupInis: [
      {
        prefsSubpath: "Starfield/StarfieldCustom.ini",
        section: "Archive",
        settings: {
          bInvalidateOlderFiles: "1",
          sResourceDataDirsFinal: "",
        },
      },
    ],
    underConstruction:
      "Starfield support is new: Step 1 (installing SFSE) is verified " +
      "working on device, including the launch swap to sfse_loader.exe. " +
      "Not yet confirmed: whether ordinary Data mods actually get picked " +
      "up via Plugins.txt, and whether the archive-invalidation ini and " +
      "runtime-repair steps are needed here the way they are on SSE/FO4. " +
      "Expect rough edges past Step 1.",
  },
  264710: {
    appId: 264710,
    displayName: "Subnautica",
    // verified against the Nexus API: 2,193 mods, 11,434 files
    nexusDomain: "subnautica",
    // Verified on device 2026-09-11: steamapps/common/Subnautica, 6.7GB.
    installDirName: "Subnautica",
    // BepInEx's plugin folder, two levels deep, which is why mods arrive
    // rooted at three different depths: "EasyCraft/EasyCraft.dll",
    // "plugins/ECCLibrary/..." and "BepInEx/plugins/ConfigurationManager/..."
    // are all the same destination (all three read off the real archives).
    // _peel_mods_path_wrappers strips the segments above the last one and
    // the installer's own unwrap handles the last.
    modsSubdir: "BepInEx/plugins",
    // Saves are shared between modded and vanilla play.
    moddedSaveWarning: false,
    // Verified on device: this depot is the WINDOWS build run through
    // Proton (Subnautica.exe, UnityPlayer.dll, and a prefix already at
    // compatdata/264710), so BepInEx's winhttp proxy is the right loader
    // and needs the dll override below. There is no native Linux build to
    // confuse it with.
    processName: "Subnautica.exe",
    framework: {
      name: "BepInEx",
      // The pack drops this at the game root and Subnautica ships no
      // winhttp.dll of its own, so its presence is the loader's presence.
      // A file rather than the BepInEx/ directory on purpose: the update
      // check reads the loader's PE version, which needs a real file.
      detectFile: "winhttp.dll",
      url: "github.com/toebeann/BepInEx.Subnautica",
      // Tobey's BepInEx Pack for Subnautica, the build the whole current
      // mod scene targets (1.79M downloads).
      nexusModId: 1108,
      installKind: "copyRoot",
      // Unity + Proton: the loader is a proxy DLL, so Wine has to prefer
      // the local copy over its own builtin. Same shape as Helldivers 2's
      // reshade override.
      launchOptionsTemplate: 'WINEDLLOVERRIDES="winhttp=n,b" %command%',
      // Every top-level name the pack's archive contains, read from the
      // real file listing. None of them exist in a vanilla Subnautica
      // install (MonoBleedingEdge, SNAppData, Subnautica.exe,
      // Subnautica32.exe, Subnautica_Data, UnityCrashHandler64.exe,
      // UnityPlayer.dll), so reset can take all of them. BepInEx/ holds
      // the plugins folder, and removing the mods with the loader is what
      // a reset to vanilla means.
      cleanupPrefixes: [
        "BepInEx",
        "winhttp.dll",
        "doorstop_config.ini",
        ".doorstop_version",
        "libdoorstop.dylib",
        "run_bepinex.sh",
        "steam_appid.txt",
        "changelog.txt",
      ],
    },
    // BepInEx itself, then Nautilus: the library the modern mods build on,
    // the way Content Patcher sits under Stardew's list.
    recommendedModIds: [1108, 1262],
  },
  848450: {
    appId: 848450,
    displayName: "Subnautica: Below Zero",
    // verified against the Nexus API: 439 mods, 2,261 files
    nexusDomain: "subnauticabelowzero",
    // Verified on device 2026-09-11: the folder is SubnauticaZero, not
    // anything containing "Below".
    installDirName: "SubnauticaZero",
    modsSubdir: "BepInEx/plugins",
    moddedSaveWarning: false,
    // Verified on device: same Unity + Proton shape as Subnautica
    // (SubnauticaZero.exe, UnityPlayer.dll, prefix at compatdata/848450).
    processName: "SubnauticaZero.exe",
    framework: {
      name: "BepInEx",
      detectFile: "winhttp.dll",
      url: "github.com/toebeann/BepInEx.Subnautica",
      // Tobey's BepInEx Pack for Subnautica Below Zero. A SEPARATE upload
      // from Subnautica's 1108, and its archive was read to confirm it is
      // the same shape: winhttp.dll and doorstop at the root, BepInEx/
      // beside them, plus a Below Zero config handler of its own.
      nexusModId: 344,
      installKind: "copyRoot",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="winhttp=n,b" %command%',
      cleanupPrefixes: [
        "BepInEx",
        "winhttp.dll",
        "doorstop_config.ini",
        ".doorstop_version",
        "libdoorstop.dylib",
        "run_bepinex.sh",
        "steam_appid.txt",
        "changelog.txt",
      ],
    },
    // BepInEx, then Nautilus BZ: Below Zero's own build of the library,
    // not Subnautica's 1262.
    recommendedModIds: [344, 373],
  },
  1962700: {
    appId: 1962700,
    displayName: "Subnautica 2",
    // verified against the Nexus API: 268 mods, 1,222 files
    nexusDomain: "subnautica2",
    // Verified on device 2026-09-11: steamapps/common/Subnautica2, and a
    // Proton prefix already at compatdata/1962700.
    installDirName: "Subnautica2",
    // Unreal Engine 5, not Unity: Engine/ and Subnautica2/Content/Paks
    // beside a Subnautica2.exe launcher. Nothing like the first two games.
    // Pak drop-ins auto-load from ~mods, which the game does not ship and
    // our installer creates, exactly as on Palworld.
    modsSubdir: "Subnautica2/Content/Paks/~mods",
    moddedSaveWarning: false,
    // The shipping binary, not the launcher stub at the game root.
    processName: "Subnautica2-Win64-Shipping.exe",
    framework: {
      name: "UE4SS",
      detectFile: "Subnautica2/Binaries/Win64/dwmapi.dll",
      url: "docs.ue4ss.com",
      // "UE4SS - Subnautica 2", the build the whole mod scene targets.
      nexusModId: 36,
      installKind: "copyRoot",
      // The archive was downloaded and listed rather than assumed: it is
      // rooted AT the Win64 folder (dwmapi.dll + ue4ss/ with UE4SS.dll,
      // UE4SS-settings.ini and a Mods/ tree), so unlike Palworld's, which
      // bakes the full path in, this one needs telling where it goes.
      installSubdir: "Subnautica2/Binaries/Win64",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dwmapi=n,b" %command%',
      // copyRoot keeps no manifest, so these prefixes ARE the manifest.
      // ue4ss/ holds the loader's own Mods dir, which is where every Lua
      // mod lives: removing it with the loader is what reset means.
      cleanupPrefixes: [
        "Subnautica2/Binaries/Win64/dwmapi.dll",
        "Subnautica2/Binaries/Win64/ue4ss",
      ],
    },
    ue4ss: {
      modsSubdir: "Subnautica2/Binaries/Win64/ue4ss/Mods",
      logicModsSubdir: "Subnautica2/Content/Paks/LogicMods",
    },
  },
  524220: {
    appId: 524220,
    displayName: "NieR:Automata",
    nexusDomain: "nierautomata", // verified live: nexusmods.com/nierautomata
    installDirName: "NieRAutomata", // verified on device
    // The game reads loose files out of data/ in preference to its .cpk
    // archives, which is how every character and outfit mod works.
    modsSubdir: "data",
    // Mods are bare files, not folders. Verified by downloading 2B -
    // Shinobi Outfit (mod 360, file 1921) on the device: the archive is
    // pl000d.dtt and pl000d.dat and nothing else.
    //
    // They do NOT go flat into data/. The game reads a loose override only
    // at the path its own archives keep that file under, so pl000d.dat
    // belongs in data/pl/. The backend routes each file there by domain
    // (_nier_data_rel), checked against all 3,563 files in the game's
    // archive index. v1.12.0 flattened them and the outfit never showed.
    //
    // Nothing the game shipped is overwritten. data/ holds the .cpk
    // archives plus loose movie/, sound/ and Enlighten/ files the game
    // ships, but none of those are .dat or .dtt (checked on the Legion,
    // 2026-09-25), and only those two kinds are ever installed.
    flatModExtensions: [".dat", ".dtt"],
    moddedSaveWarning: false,
    processName: "NieRAutomata.exe", // verified on device
    // Out of construction 2026-09-25, after a session on the Legion Go 2:
    // outfit, model and inventory mods played, and the HD Texture Pack
    // installed through the plugin (Special K textures built into the
    // game's own files, 295 of them, 3m36s) and uninstalled back to the
    // game's own archives. Special K itself crashes NieR under Proton 11,
    // which is why packs are converted rather than injected; the mod page
    // says so before the click. Requested in issue #25.
  },
  1328670: {
    appId: 1328670,
    displayName: "Mass Effect Legendary Edition",
    nexusDomain: "masseffectlegendaryedition", // ~2,600 mods
    installDirName: "Mass Effect Legendary Edition",
    // One app, three games: Game/ME1, Game/ME2, Game/ME3, each with its own
    // BioGame/DLC. The mod's moddesc.ini says which one it is for, so the
    // backend routes by mod, not by this folder.
    modsSubdir: "Game",
    installMode: "masseffect",
    moddedSaveWarning: false,
    ownLauncher: true,
    processName: "MassEffect3.exe",
    // The games ignore DLC_MOD folders until LEBinkProxy replaces the Bink
    // DLL in each game's Binaries/Win64. ME3Tweaks Mod Manager installs
    // the same file; ours comes from its repository, pinned by hash.
    framework: {
      name: "Bink bypass",
      detectFile: "Game/ME3/Binaries/Win64/bink2w64_original.dll",
      url: "github.com/ME3Tweaks/LEBinkProxy",
      installKind: "masseffectBink",
    },
    // The three community patches and the two most endorsed DLC mods.
    recommendedModIds: [23, 8, 13, 422, 426],
    // Desktop Windows programs the community lists as requirements out of
    // habit. Neither is a mod: 2 is ME3Tweaks Mod Manager, which the Merge
    // mod support step installs and drives, and 20 is the Trilogy Save
    // Editor, which does not belong on a Deck at all.
    heroExcludeModIds: [2, 20],
    managedRequirementNotes: {
      2: "installed by the Merge mod support step",
      20: "a PC save editor, not needed to play",
    },
    underConstruction:
      "Mass Effect support is new and still being tested. Mods that add " +
      "content install and have been played on a Steam Deck. Texture packs " +
      "work when they ship as a Mod Manager package, which the big ones do.\n\n" +
      "Mods that edit the game's own files, which includes all three " +
      "community patches, need the Merge mod support step below. That step " +
      "is new and has had less testing than the rest.\n\n" +
      "Not supported: ASI plugins, and mods that only ship for the original " +
      "trilogy rather than Legendary Edition.",
  },
  356190: {
    appId: 356190, // verified on device: appmanifest_356190.acf
    displayName: "Shadow of War",
    nexusDomain: "middleearthshadowofwar", // verified: game id 2506, 185 mods
    installDirName: "ShadowOfWar", // verified on device (acf installdir)
    // Everything that loads a mod lives beside the exe in x64/. The
    // plugins folder does not ship with the game - the dll loader's own
    // instructions are "create a plugins folder" - so our installer makes
    // it, and both loaders and every mod land under it.
    modsSubdir: "x64/plugins",
    monolithArchiveExt: ".arch06",
    // Saves are the game's own; nothing this installs touches them.
    moddedSaveWarning: false,
    // Game-root-relative: the exe is in x64/, not at the root, so the PE
    // version read finds it.
    processName: "x64/ShadowOfWar.exe", // verified on device
    // survivalizeed's loader, not ReaperAnon's Middle Earth Mod Loader.
    // Deliberate: the MEML build needs the game's bink2w64.dll renamed by
    // hand, has known DirectX crashes when the options menu is opened,
    // and draws its own ImGui UI over the game - none of which is
    // reasonable to ask of someone on a controller. This one is a patched
    // copy of the game's bink2w64.dll with one extra import, so it needs
    // no renaming and no UI. Archive verified 2026-09-06: two files,
    // bink2w64.dll (375808 B) and ShadowOfWarDllLoader.dll.
    framework: {
      name: "Shadow of War DLL Loader",
      detectFile: "x64/ShadowOfWarDllLoader.dll",
      url: "nexusmods.com/middleearthshadowofwar/mods/99",
      nexusModId: 99,
      installKind: "copyRoot",
      installSubdir: "x64",
      // It writes over the game's own bink2w64.dll. Backed up first, and
      // put back by reset - see backupFiles.
      backupFiles: ["x64/bink2w64.dll"],
      // The loader's own file plus the folder it reads. bink2w64.dll is
      // NOT here: it is a game file we overwrote, and reset restores it
      // from the backup rather than deleting it.
      cleanupPrefixes: ["x64/ShadowOfWarDllLoader.dll", "x64/plugins"],
    },
    // The Packet Loader's console. Confirmed on device: unmapping it
    // reveals the game, which was running the whole time.
    loaderConsole: { titlePrefix: "SoWPL", name: "Packet Loader console" },
    extraFrameworks: [
      {
        // The asset-swap half. Its own page: "Get the Shadow of War Dll
        // Loader and put the ShadowOfWarPacketLoader.dll and the
        // PacketLoader folder into the plugins folder" - so the archive is
        // already plugins-relative and merges into x64/ unflattened.
        // Verified 2026-09-06: plugins/ShadowOfWarPacketLoader.dll plus
        // plugins/PacketLoader/{Internal,PLG1Packets,PLG2Packets}.
        name: "Packet Loader",
        detectFile: "x64/plugins/ShadowOfWarPacketLoader.dll",
        url: "nexusmods.com/middleearthshadowofwar/mods/49",
        nexusModId: 49,
        installKind: "copyRoot",
        installSubdir: "x64",
        cleanupPrefixes: [
          "x64/plugins/ShadowOfWarPacketLoader.dll",
          "x64/plugins/PacketLoader",
        ],
      },
    ],
    // A third of this game's Nexus catalogue is ReShade presets, and they
    // ship the injector as dxgi.dll beside the exe - which is x64/ here,
    // not the game root.
    reshade: {
      subdir: "x64",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="dxgi=n,b" %command%',
    },
    heroExcludeModIds: [
      125, // Mod Organizer 2 extension: a desktop mod manager's plugin
      198, // trainer: a separate Windows exe run alongside the game
    ],
    incompatibleMods: {
      125: "This is a support plugin for the desktop app Mod Organizer 2, not a mod for the game. There is nothing in it to install here.",
      198: "This is a trainer - a separate Windows program you run alongside the game. It cannot be installed as a mod, and there is no way to run it from Gaming Mode.",
    },
    // Packet mods are the tier the loaders exist for, so the heroes are
    // ones that exercise it rather than the ReShade presets that top the
    // endorsement counts.
    recommendedModIds: [127, 8, 2],
  },
  241930: {
    appId: 241930, // verified on device: appmanifest_241930.acf
    displayName: "Shadow of Mordor",
    nexusDomain: "middleearthshadowofmordor", // verified: game id 1730, 41 mods
    installDirName: "ShadowOfMordor", // verified on device (acf installdir)
    monolithArchiveExt: ".arch05",
    // Same engine as Shadow of War two years earlier: exe and loaders in
    // x64/, archives named in x64/default.archcfg, loose files under
    // game/ read before the archives.
    modsSubdir: "x64/plugins",
    moddedSaveWarning: false,
    processName: "x64/ShadowOfMordor.exe", // verified on device
    // No framework, deliberately. The whole catalogue is 41 mods and it
    // was read end to end (2026-09-06): the dll loader on it has 8
    // endorsements, nothing requires it, and the one patch pack that
    // needs a loader ships its own as winmm.dll. Declaring a setup step
    // here would replace the game's bink2w64.dll for the benefit of
    // almost nothing.
    //
    // What the catalogue actually is: about half ReShade presets, a
    // large group of save games, three loose-file video removers, two
    // button-prompt archives, and a handful of trainers and Cheat Engine
    // tables. The three tiers below cover everything installable.
    reshade: {
      subdir: "x64",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="d3d11=n,b" %command%',
    },
    heroExcludeModIds: [
      32, // trainer: a separate Windows program
      10, // xdelta patcher driven by a .bat - the most endorsed mod here
      27, // Cheat Engine table
    ],
    incompatibleMods: {
      10: "This mod patches one of the game's own archives by running a Windows batch file (xdelta), which rewrites UI_GFX.arch05 in place. This plugin does not run installers that rewrite shipped archives - its page describes doing it by hand in Desktop Mode.",
      27: "This is a Cheat Engine table: a script for a separate Windows program that attaches to the running game. There is nothing to install, and no way to run Cheat Engine from Gaming Mode.",
      32: "This is a trainer - a separate Windows program you run alongside the game. It cannot be installed as a mod, and there is no way to run one from Gaming Mode.",
    },
    // One per tier, all three verified against the real download: an
    // .arch05 that needs registering, a loose game/ tree that replaces
    // shipped files, and a proxy-dll loader package.
    recommendedModIds: [41, 26, 36],
  },
  1868140: {
    appId: 1868140,
    displayName: "Dave the Diver",
    nexusDomain: "davethediver",
    installDirName: "Dave the Diver",
    modsSubdir: "BepInEx/plugins",
    moddedSaveWarning: false, // saves shared between modded/vanilla
    processName: "DaveTheDiver.exe",
    framework: {
      name: "BepInEx",
      // BepInEx 6 IL2CPP Pack (Nexus mod 3 on davethediver), the build
      // the mod scene targets. Unity IL2CPP, Windows x64 — not Mono, not
      // BepInEx 5. Same winhttp.dll proxy mechanism as Subnautica.
      detectFile: "winhttp.dll",
      url: "www.nexusmods.com/davethediver/mods/3",
      nexusModId: 3,
      installKind: "copyRoot",
      // BepInEx 6 IL2CPP needs the winhttp proxy override under Proton,
      // same as Subnautica.
      launchOptionsTemplate: 'WINEDLLOVERRIDES="winhttp=n,b" %command%',
      // Standard BepInEx 6 IL2CPP root artifacts (winhttp.dll proxy +
      // Unity Doorstop files + the BepInEx core dir). None exist in a
      // vanilla install. Verify against the real pack archive on device.
      cleanupPrefixes: [
        "BepInEx",
        "winhttp.dll",
        "doorstop_config.ini",
        ".doorstop_version",
      ],
    },
  },
  275850: {
    appId: 275850,
    displayName: "No Man's Sky",
    nexusDomain: "nomanssky",
    installDirName: "No Man's Sky",
    modsSubdir: "GAMEDATA/MODS",
    moddedSaveWarning: false, // saves shared between modded/vanilla
    processName: "NMS.exe",
    // No framework: NMS uses a native mod system. Mods are folders of
    // .MBIN/.EXML files placed in GAMEDATA/MODS/<ModName>/. The default
    // "folder" install mode peels one top-level folder from each archive
    // and drops it into GAMEDATA/MODS/, matching how AMUMSS and the
    // community package mods.
  },
  368260: {
    appId: 368260,
    displayName: "Marvel's Midnight Suns",
    nexusDomain: "marvelsmidnightsuns",
    installDirName: "Marvel's Midnight Suns",
    // Unreal Engine 4, not Unity: pak drop-ins auto-load from ~mods,
    // same layout as Palworld and Subnautica 2.
    modsSubdir: "MidnightSuns/Content/Paks/~mods",
    moddedSaveWarning: false, // pak mods bake into the vanilla save
    processName: "MidnightSuns-Win64-Shipping.exe",
    // No framework: pure pak drop-ins, no BepInEx/UE4SS.
  },
  517630: {
    appId: 517630,
    displayName: "Just Cause 4",
    nexusDomain: "justcause4",
    installDirName: "Just Cause 4",
    modsSubdir: "dropzone",
    moddedSaveWarning: false, // saves shared between modded/vanilla
    processName: "JustCause4.exe",
    // No framework: the Avalanche engine loads dropzone/ as a virtual
    // filesystem when launched with --vfs-fs dropzone. No DLL proxy,
    // no GUI installer — just launch options.
    launcherBypass: {
      launchOptionsTemplate: "--vfs-fs dropzone %command%",
    },
  },
  599140: {
    appId: 599140,
    displayName: "Graveyard Keeper",
    nexusDomain: "graveyardkeeper",
    installDirName: "Graveyard Keeper",
    modsSubdir: "BepInEx/plugins",
    moddedSaveWarning: false, // saves shared between modded/vanilla
    processName: "Graveyard Keeper.exe",
    // BepInEx 5 (Mono), not 6 IL2CPP: Unity Mono, doorstop-loaded via
    // winhttp.dll. Community loader pack is Nexus mod 79. Same root
    // footprint as the IL2CPP games (winhttp.dll + doorstop + BepInEx/),
    // same Proton proxy override. NOTE: the Steam build flipped to
    // 32-bit in Nov 2026; mod 79's main archive is 64-bit and may need
    // the 32-bit optional file (file_id 1051) + fix mod 215.
    framework: {
      name: "BepInEx",
      detectFile: "winhttp.dll",
      url: "www.nexusmods.com/graveyardkeeper/mods/79",
      nexusModId: 79,
      installKind: "copyRoot",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="winhttp=n,b" %command%',
      cleanupPrefixes: [
        "BepInEx",
        "winhttp.dll",
        "doorstop_config.ini",
        ".doorstop_version",
      ],
    },
  },
  1658040: {
    appId: 1658040,
    displayName: "I Am Future",
    nexusDomain: "iamfuture",
    installDirName: "I Am Future",
    modsSubdir: "BepInEx/plugins",
    moddedSaveWarning: false,
    processName: "I Am Future.exe",
    framework: {
      name: "BepInEx",
      detectFile: "winhttp.dll",
      url: "www.nexusmods.com/iamfuture/mods/1",
      nexusModId: 1,
      installKind: "copyRoot",
      launchOptionsTemplate: 'WINEDLLOVERRIDES="winhttp=n,b" %command%',
      cleanupPrefixes: [
        "BepInEx",
        "winhttp.dll",
        "doorstop_config.ini",
        ".doorstop_version",
      ],
    },
  },
};

/** Positional params several backend calls need for install-mode dispatch. */
export function modeParams(
  g: SupportedGame
): [InstallMode, number, string, "starred" | "listed"] {
  return [
    g.installMode ?? "folder",
    g.appId,
    g.pluginsTxtSubpath ?? "",
    g.pluginsTxtStyle ?? "starred",
  ];
}

export function getSupportedGame(appId: number | undefined): SupportedGame | undefined {
  return appId === undefined ? undefined : SUPPORTED_GAMES[appId];
}

// v1 is single-game: the full-screen browser falls back to StS2 when no
// supported game is running.
export const DEFAULT_GAME = SUPPORTED_GAMES[2868840];

export const ALL_GAMES: SupportedGame[] = Object.values(SUPPORTED_GAMES);

// ---- Active-game context ----------------------------------------------------
// The plugin always follows what the user is doing: the running supported
// game, else the supported game page they're viewing, else the last
// supported game this session touched, else the default. There is
// deliberately NO manual game selection - unsupported contexts just say so.

let lastActiveAppId: number | undefined;

export function noteActiveGame(appId: number): void {
  lastActiveAppId = appId;
}

export function getLastActiveGame(): SupportedGame | undefined {
  return getSupportedGame(lastActiveAppId);
}

export function getActiveGame(runningAppId: number | undefined): SupportedGame {
  return (
    getSupportedGame(runningAppId) ?? getLastActiveGame() ?? DEFAULT_GAME
  );
}
