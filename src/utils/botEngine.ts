import { getServerBotById, type ServerBotId } from '../data/serverBots';
import type { PollOption, UserProfile } from '../types';

export const BOT_MSG_PREFIX = '[BOT_MSG:';

export interface BotSlashCommandSpec {
  command: string;
  usage: string;
  description: string;
  botId: ServerBotId;
  botName: string;
  insertText: string;
  autoSubmit?: boolean;
  requiresSquadPing?: boolean;
}

export const SLASH_COMMAND_CATALOG: BotSlashCommandSpec[] = [
  {
    command: '/bothelp',
    usage: '/bothelp',
    description: 'Lists all available server bot commands and examples',
    botId: 'mychat-bot',
    botName: 'MyChat Bot',
    insertText: '/bothelp',
    autoSubmit: true,
  },
  {
    command: '/room',
    usage: '/room [game] [code]',
    description: 'Post a Match Room card with 1-Tap Copy room code',
    botId: 'squad-master',
    botName: 'Squad Master',
    insertText: '/room ',
  },
  {
    command: '/team',
    usage: '/team @user1 @user2 @user3 @user4',
    description: 'Shuffle tagged or online players into Team Alpha vs Bravo',
    botId: 'squad-master',
    botName: 'Squad Master',
    insertText: '/team ',
  },
  {
    command: '/poll',
    usage: '/poll "Question?" "Option 1" "Option 2"',
    description: 'Create an interactive live voting poll in the channel',
    botId: 'mychat-bot',
    botName: 'MyChat Bot',
    insertText: '/poll "Question?" "Option 1" "Option 2"',
  },
  {
    command: '/wheel',
    usage: '/wheel Option 1, Option 2, Option 3',
    description: 'Spin a synchronized prize/map/player wheel (2–12 choices)',
    botId: 'mychat-bot',
    botName: 'MyChat Bot',
    insertText: '/wheel ',
  },
  {
    command: '/roll',
    usage: '/roll [max]',
    description: 'Roll a random number from 1 to max (default 100)',
    botId: 'mychat-bot',
    botName: 'MyChat Bot',
    insertText: '/roll ',
  },
  {
    command: '/coin',
    usage: '/coin',
    description: 'Flip a coin (Heads or Tails) for quick tie-breakers',
    botId: 'mychat-bot',
    botName: 'MyChat Bot',
    insertText: '/coin',
    autoSubmit: true,
  },
  {
    command: '/welcome',
    usage: '/welcome',
    description: 'Post the server welcome greeting and community rules card',
    botId: 'mod-guard',
    botName: 'Mod Guard',
    insertText: '/welcome',
    autoSubmit: true,
  },
  {
    command: '/squad',
    usage: '/squad [note]',
    description: 'Ping online teammates to join your active Voice Lobby',
    botId: 'squad-master',
    botName: 'Squad Master',
    insertText: '/squad ',
    requiresSquadPing: true,
  },
];

export type BotEmbedKind =
  | 'help'
  | 'room'
  | 'teams'
  | 'roll'
  | 'coin'
  | 'wheel'
  | 'welcome'
  | 'tip'
  | 'scrims'
  | 'announcement'
  | 'auto-reply';

export interface BotMessagePayload {
  botId: ServerBotId;
  kind: BotEmbedKind;
  triggeredBy?: string;
  title: string;
  body?: string;
  game?: string;
  roomCode?: string;
  teamAlpha?: string[];
  teamBravo?: string[];
  standingsLines?: string[];
  metaPairs?: Array<{ label: string; value: string }>;
  rollValue?: number;
  rollMax?: number;
  coinResult?: 'Heads' | 'Tails';
  wheelOptions?: string[];
  wheelWinnerIndex?: number;
  wheelSpinSeed?: number;
  serverName?: string;
  memberName?: string;
  usageExample?: string;
}

export function formatBotMessageToken(payload: BotMessagePayload): string {
  return `${BOT_MSG_PREFIX}${JSON.stringify(payload)}]`;
}

export function parseBotMessageToken(
  content?: string | null
): BotMessagePayload | null {
  if (typeof content !== 'string') return null;
  const trimmed = content.trim();
  if (!trimmed.startsWith(BOT_MSG_PREFIX) || !trimmed.endsWith(']')) {
    return null;
  }
  try {
    const raw = trimmed.slice(BOT_MSG_PREFIX.length, -1);
    const parsed = JSON.parse(raw) as Partial<BotMessagePayload>;
    if (!parsed || typeof parsed.kind !== 'string' || typeof parsed.title !== 'string') {
      return null;
    }
    const bot = getServerBotById(parsed.botId);
    return {
      botId: bot.id,
      kind: parsed.kind as BotEmbedKind,
      triggeredBy: typeof parsed.triggeredBy === 'string' ? parsed.triggeredBy : undefined,
      title: parsed.title,
      body: typeof parsed.body === 'string' ? parsed.body : undefined,
      game: typeof parsed.game === 'string' ? parsed.game : undefined,
      roomCode: typeof parsed.roomCode === 'string' ? parsed.roomCode : undefined,
      teamAlpha: Array.isArray(parsed.teamAlpha)
        ? parsed.teamAlpha.filter((x): x is string => typeof x === 'string')
        : undefined,
      teamBravo: Array.isArray(parsed.teamBravo)
        ? parsed.teamBravo.filter((x): x is string => typeof x === 'string')
        : undefined,
      standingsLines: Array.isArray(parsed.standingsLines)
        ? parsed.standingsLines.filter((x): x is string => typeof x === 'string')
        : undefined,
      metaPairs: Array.isArray(parsed.metaPairs)
        ? parsed.metaPairs.filter(
            (m): m is { label: string; value: string } =>
              Boolean(m && typeof m.label === 'string' && typeof m.value === 'string')
          )
        : undefined,
      rollValue: typeof parsed.rollValue === 'number' ? parsed.rollValue : undefined,
      rollMax: typeof parsed.rollMax === 'number' ? parsed.rollMax : undefined,
      coinResult:
        parsed.coinResult === 'Heads' || parsed.coinResult === 'Tails'
          ? parsed.coinResult
          : undefined,
      wheelOptions: Array.isArray(parsed.wheelOptions)
        ? parsed.wheelOptions.filter((x): x is string => typeof x === 'string')
        : undefined,
      wheelWinnerIndex:
        typeof parsed.wheelWinnerIndex === 'number' ? parsed.wheelWinnerIndex : undefined,
      wheelSpinSeed:
        typeof parsed.wheelSpinSeed === 'number' ? parsed.wheelSpinSeed : undefined,
      serverName: typeof parsed.serverName === 'string' ? parsed.serverName : undefined,
      memberName: typeof parsed.memberName === 'string' ? parsed.memberName : undefined,
      usageExample:
        typeof parsed.usageExample === 'string' ? parsed.usageExample : undefined,
    };
  } catch {
    return null;
  }
}

export function buildWelcomeBotMessageToken(params: {
  serverName?: string;
  memberName?: string;
  triggeredBy?: string;
}): string {
  const serverLabel = params.serverName?.trim() || 'this server';
  const greetingName = params.memberName?.trim();

  return formatBotMessageToken({
    botId: 'mod-guard',
    kind: 'welcome',
    triggeredBy: params.triggeredBy,
    serverName: serverLabel,
    memberName: greetingName,
    title: greetingName
      ? `Welcome to ${serverLabel}, ${greetingName}!`
      : `Welcome to ${serverLabel}!`,
    body: 'Be respectful, drop room codes with /room, balance custom lobbies with /team, and hop into Voice Lobby anytime.',
  });
}

function normalizeSmartQuotes(text: string): string {
  return text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

function extractQuotedSegments(input: string): string[] {
  const normalized = normalizeSmartQuotes(input);
  const matches: string[] = [];
  const regex = /"([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    const val = match[1].trim();
    if (val) matches.push(val);
  }
  return matches;
}

function shuffleStrings(items: string[]): string[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type BotCommandExecutionResult =
  | { type: 'not-command' }
  | { type: 'squad-ping'; note?: string }
  | { type: 'message'; content: string }
  | {
      type: 'poll';
      question: string;
      options: PollOption[];
      allowMultiple: boolean;
    };

export function executeBotSlashCommand(params: {
  rawInput: string;
  triggeredBy: string;
  members?: UserProfile[];
  serverName?: string;
}): BotCommandExecutionResult {
  const trimmed = params.rawInput.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return { type: 'not-command' };
  }

  const spaceIdx = trimmed.search(/\s/);
  const cmd = (spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx)).toLowerCase();
  const args = spaceIdx === -1 ? '' : trimmed.slice(spaceIdx + 1).trim();

  if (cmd === '/squad') {
    return { type: 'squad-ping', note: args || undefined };
  }

  if (cmd === '/bothelp' || cmd === '/help') {
    return {
      type: 'message',
      content: formatBotMessageToken({
        botId: 'mychat-bot',
        kind: 'help',
        triggeredBy: params.triggeredBy,
        title: 'MyChat Server Bot Commands',
        body: 'Run any slash command below inside text channels:',
      }),
    };
  }

  if (cmd === '/room') {
    if (!args) {
      return {
        type: 'message',
        content: formatBotMessageToken({
          botId: 'squad-master',
          kind: 'tip',
          triggeredBy: params.triggeredBy,
          title: 'Squad Master — /room Usage Tip',
          body: 'Provide a game name and room code so teammates can copy it in one tap.',
          usageExample: '/room Free Fire 482910',
        }),
      };
    }

    const quoted = extractQuotedSegments(args);
    let game = 'Custom Match';
    let roomCode = '';

    if (quoted.length >= 2) {
      game = quoted[0];
      roomCode = quoted[1];
    } else {
      const tokens = args.split(/\s+/).filter(Boolean);
      if (tokens.length === 1) {
        roomCode = tokens[0];
      } else {
        roomCode = tokens[tokens.length - 1];
        game = tokens.slice(0, -1).join(' ');
      }
    }

    if (!roomCode) {
      return {
        type: 'message',
        content: formatBotMessageToken({
          botId: 'squad-master',
          kind: 'tip',
          triggeredBy: params.triggeredBy,
          title: 'Squad Master — /room Usage Tip',
          body: 'Missing room code. Include the code at the end of the command.',
          usageExample: '/room Free Fire 482910',
        }),
      };
    }

    return {
      type: 'message',
      content: formatBotMessageToken({
        botId: 'squad-master',
        kind: 'room',
        triggeredBy: params.triggeredBy,
        title: `${game} Custom Room`,
        game,
        roomCode,
      }),
    };
  }

  if (cmd === '/team') {
    const members = params.members ?? [];
    const mentionedHandles = Array.from(args.matchAll(/@([a-zA-Z0-9._-]+)/g)).map(
      (m) => m[1]
    );

    let playerNames: string[] = [];

    if (mentionedHandles.length > 0) {
      playerNames = mentionedHandles.map((handle) => {
        const lower = handle.toLowerCase();
        const found = members.find(
          (m) =>
            m.username.replace(/\s+/g, '_').toLowerCase() === lower ||
            m.username.toLowerCase() === lower ||
            m.displayName.replace(/\s+/g, '_').toLowerCase() === lower
        );
        return found ? found.displayName : handle;
      });
    } else if (args) {
      const rawTokens = args
        .split(/[\s,]+/)
        .map((t) => t.replace(/^@/, '').trim())
        .filter(Boolean);
      playerNames = rawTokens;
    } else {
      const online = members
        .filter((m) => m.status !== 'offline')
        .map((m) => m.displayName);
      playerNames = online.length >= 2 ? online : members.map((m) => m.displayName);
    }

    const uniquePlayers = Array.from(new Set(playerNames)).filter(Boolean);
    if (uniquePlayers.length < 2) {
      return {
        type: 'message',
        content: formatBotMessageToken({
          botId: 'squad-master',
          kind: 'tip',
          triggeredBy: params.triggeredBy,
          title: 'Squad Master — /team Usage Tip',
          body: 'Tag at least 2 players (or have 2+ online server members) to shuffle Team Alpha vs Team Bravo.',
          usageExample: '/team @Alex @Sam @Rohan @Leo',
        }),
      };
    }

    const shuffled = shuffleStrings(uniquePlayers);
    const midpoint = Math.ceil(shuffled.length / 2);
    const teamAlpha = shuffled.slice(0, midpoint);
    const teamBravo = shuffled.slice(midpoint);

    return {
      type: 'message',
      content: formatBotMessageToken({
        botId: 'squad-master',
        kind: 'teams',
        triggeredBy: params.triggeredBy,
        title: 'Balanced Squad Shuffle',
        teamAlpha,
        teamBravo,
      }),
    };
  }

  if (cmd === '/poll') {
    const quoted = extractQuotedSegments(args);
    let parts = quoted;

    if (parts.length < 3 && args.includes('|')) {
      parts = args
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
    }

    if (parts.length < 3) {
      return {
        type: 'message',
        content: formatBotMessageToken({
          botId: 'mychat-bot',
          kind: 'tip',
          triggeredBy: params.triggeredBy,
          title: 'MyChat Bot — /poll Usage Tip',
          body: 'Provide a question and 2 to 6 choices inside quotes (or separated by |).',
          usageExample: '/poll "Next Map?" "Bermuda" "Purgatory" "Kalahari"',
        }),
      };
    }

    const question = parts[0];
    const optionTexts = parts.slice(1, 7);
    const options: PollOption[] = optionTexts.map((text, idx) => ({
      id: `opt-${idx + 1}`,
      text,
    }));

    return {
      type: 'poll',
      question,
      options,
      allowMultiple: false,
    };
  }

  if (cmd === '/roll') {
    let max = 100;
    if (args) {
      const parsed = Number(args.split(/\s+/)[0]);
      if (!Number.isFinite(parsed) || parsed < 2 || parsed > 1_000_000) {
        return {
          type: 'message',
          content: formatBotMessageToken({
            botId: 'mychat-bot',
            kind: 'tip',
            triggeredBy: params.triggeredBy,
            title: 'MyChat Bot — /roll Usage Tip',
            body: 'Pass a number between 2 and 1,000,000 (or omit it to roll 1–100).',
            usageExample: '/roll 100',
          }),
        };
      }
      max = Math.floor(parsed);
    }

    const rollValue = Math.floor(Math.random() * max) + 1;
    return {
      type: 'message',
      content: formatBotMessageToken({
        botId: 'mychat-bot',
        kind: 'roll',
        triggeredBy: params.triggeredBy,
        title: `Rolled ${rollValue}`,
        rollValue,
        rollMax: max,
      }),
    };
  }

  if (cmd === '/coin') {
    const coinResult: 'Heads' | 'Tails' = Math.random() < 0.5 ? 'Heads' : 'Tails';
    return {
      type: 'message',
      content: formatBotMessageToken({
        botId: 'mychat-bot',
        kind: 'coin',
        triggeredBy: params.triggeredBy,
        title: `Coin Flip: ${coinResult}!`,
        coinResult,
      }),
    };
  }

  if (cmd === '/wheel') {
    const wheelOptions = args
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);

    if (wheelOptions.length < 2) {
      return {
        type: 'message',
        content: formatBotMessageToken({
          botId: 'mychat-bot',
          kind: 'tip',
          triggeredBy: params.triggeredBy,
          title: 'Spin the Wheel — Usage Hint',
          body: 'Usage: /wheel Option 1, Option 2, Option 3',
          usageExample: '/wheel Bermuda, Purgatory, Alpine, Kalahari',
        }),
      };
    }

    const wheelWinnerIndex = Math.floor(Math.random() * wheelOptions.length);
    const wheelSpinSeed = Date.now() + Math.floor(Math.random() * 10000);

    return {
      type: 'message',
      content: formatBotMessageToken({
        botId: 'mychat-bot',
        kind: 'wheel',
        triggeredBy: params.triggeredBy,
        title: 'Spin the Wheel',
        body: `${wheelOptions.length} choices entered — synced across the channel!`,
        wheelOptions,
        wheelWinnerIndex,
        wheelSpinSeed,
      }),
    };
  }

  if (cmd === '/welcome') {
    return {
      type: 'message',
      content: buildWelcomeBotMessageToken({
        serverName: params.serverName,
        triggeredBy: params.triggeredBy,
      }),
    };
  }

  return {
    type: 'message',
    content: formatBotMessageToken({
      botId: 'mychat-bot',
      kind: 'tip',
      triggeredBy: params.triggeredBy,
      title: `Unknown Command "${cmd}"`,
      body: 'Type /bothelp to view all built-in server bot commands.',
      usageExample: '/bothelp',
    }),
  };
}
