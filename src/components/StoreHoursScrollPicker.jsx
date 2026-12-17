import React, { useCallback, useEffect, useRef, useState } from "react";
import "../styles/registrationForm.css";

const ITEM_HEIGHT = 40;
const VISIBLE_ROWS = 5;
const PICKER_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS;
const PAD = (PICKER_HEIGHT - ITEM_HEIGHT) / 2;

const HOURS_12 = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = [0, 15, 30, 45];

const PERIODS = ["AM", "PM"];
const DAYS = [
  { id: "Mon", label: "Monday" },
  { id: "Tue", label: "Tuesday" },
  { id: "Wed", label: "Wednesday" },
  { id: "Thu", label: "Thursday" },
  { id: "Fri", label: "Friday" },
  { id: "Sat", label: "Saturday" },
  { id: "Sun", label: "Sunday" },
];
const DEFAULT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const ALL_DAYS = DAYS.map(({ id }) => id);
const DEFAULT_RANGE = {
  oh: 9,
  om: 0,
  op: "AM",
  ch: 5,
  cm: 0,
  cp: "PM",
};

export const DEFAULT_STORE_HOURS = "Mon-Fri | 9:00 AM – 5:00 PM";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function snapMinute(m) {
  const allowed = MINUTES;
  return allowed.reduce((best, x) =>
    Math.abs(x - m) < Math.abs(best - m) ? x : best,
  );
}

const TIME_RANGE_RE =
  /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/gi;

function parseDays(dayText) {
  if (/^every day$/i.test(dayText.trim())) return ALL_DAYS;

  const aliases = new Map();
  DAYS.forEach(({ id, label }, index) => {
    aliases.set(id.toLowerCase(), index);
    aliases.set(label.toLowerCase(), index);
  });

  const selected = new Set();
  for (const token of dayText.split(",")) {
    const parts = token.trim().split(/\s*[-–]\s*/);
    const start = aliases.get(parts[0]?.toLowerCase());
    const end = parts.length === 2 ? aliases.get(parts[1]?.toLowerCase()) : start;
    if (start === undefined || end === undefined || parts.length > 2) {
      return null;
    }

    let day = start;
    while (true) {
      selected.add(ALL_DAYS[day]);
      if (day === end) break;
      day = (day + 1) % ALL_DAYS.length;
    }
  }

  return selected.size ? ALL_DAYS.filter((day) => selected.has(day)) : null;
}

function formatDays(days) {
  if (days.length === ALL_DAYS.length) return "Every day";

  const dayIndexes = days
    .map((day) => ALL_DAYS.indexOf(day))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b);
  const ranges = [];
  for (let i = 0; i < dayIndexes.length; ) {
    let end = i;
    while (
      end + 1 < dayIndexes.length &&
      dayIndexes[end + 1] === dayIndexes[end] + 1
    ) {
      end += 1;
    }
    ranges.push(
      dayIndexes[i] === dayIndexes[end]
        ? ALL_DAYS[dayIndexes[i]]
        : `${ALL_DAYS[dayIndexes[i]]}-${ALL_DAYS[dayIndexes[end]]}`,
    );
    i = end + 1;
  }

  return ranges.join(", ");
}

function parseTimeRanges(value) {
  const matches = [...value.matchAll(TIME_RANGE_RE)];
  if (matches.length < 1 || matches.length > 2) return null;

  return matches.map((match) => ({
    oh: Math.min(12, Math.max(1, Number(match[1]))),
    om: snapMinute(Math.min(59, Math.max(0, Number(match[2] || 0)))),
    op: match[3].toUpperCase(),
    ch: Math.min(12, Math.max(1, Number(match[4]))),
    cm: snapMinute(Math.min(59, Math.max(0, Number(match[5] || 0)))),
    cp: match[6].toUpperCase(),
  }));
}

function parseStoreHours(value) {
  const fallback = {
    days: DEFAULT_DAYS,
    ranges: [DEFAULT_RANGE],
    matched: false,
  };
  if (!value || typeof value !== "string") return fallback;

  const scheduleParts = value.trim().match(/^(.+?)\s*(?:\||·|,\s+)\s*(.+)$/);
  const days = scheduleParts ? parseDays(scheduleParts[1]) : ALL_DAYS;
  const ranges = parseTimeRanges(scheduleParts ? scheduleParts[2] : value);
  if (!days || !ranges) return fallback;

  return { days, ranges, matched: true };
}

export function isStoreHoursFormat(value) {
  return parseStoreHours(value).matched;
}

function formatTimeRange(range) {
  return `${range.oh}:${pad2(range.om)} ${range.op} – ${range.ch}:${pad2(range.cm)} ${range.cp}`;
}

function formatStoreHours(days, ranges) {
  return `${formatDays(days)} | ${ranges.map(formatTimeRange).join("; ")}`;
}

function timeToMinutes(hour, minute, period) {
  return (hour % 12) * 60 + minute + (period === "PM" ? 12 * 60 : 0);
}

function timeFromMinutes(minutes) {
  const normalized = ((minutes % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  return {
    hour: hour24 % 12 || 12,
    minute: normalized % 60,
    period: hour24 >= 12 ? "PM" : "AM",
  };
}

function splitRange(range) {
  const start = timeToMinutes(range.oh, range.om, range.op);
  let end = timeToMinutes(range.ch, range.cm, range.cp);
  if (end <= start) end += 1440;
  const midpoint = Math.round(((start + end) / 2) / 15) * 15;
  const gap = Math.min(60, Math.floor((end - start) / 120) * 30);
  const firstClose = timeFromMinutes(midpoint - gap / 2);
  const secondOpen = timeFromMinutes(midpoint + gap / 2);
  const firstRange = {
    ...range,
    ch: firstClose.hour,
    cm: firstClose.minute,
    cp: firstClose.period,
  };
  const secondRange = {
    ...range,
    oh: secondOpen.hour,
    om: secondOpen.minute,
    op: secondOpen.period,
  };

  return [firstRange, secondRange];
}

function ScrollNumberColumn({
  values,
  selected,
  onSelect,
  width,
  format,
  ariaLabel,
}) {
  const ref = useRef(null);
  const scrollEnd = useRef(null);

  const scrollToIndex = useCallback(
    (index, smooth) => {
      const el = ref.current;
      if (!el) return;
      const i = Math.max(0, Math.min(values.length - 1, index));
      el.scrollTo({
        top: i * ITEM_HEIGHT,
        behavior: smooth ? "smooth" : "auto",
      });
    },
    [values.length],
  );

  useEffect(() => {
    const idx = values.indexOf(selected);
    if (idx < 0) return;
    scrollToIndex(idx, false);
  }, [selected, values, scrollToIndex]);

  const handleScroll = () => {
    const el = ref.current;
    if (!el) return;
    if (scrollEnd.current) clearTimeout(scrollEnd.current);
    scrollEnd.current = setTimeout(() => {
      const raw = el.scrollTop / ITEM_HEIGHT;
      const idx = Math.round(raw);
      const clamped = Math.max(0, Math.min(values.length - 1, idx));
      el.scrollTo({ top: clamped * ITEM_HEIGHT, behavior: "smooth" });
      if (values[clamped] !== undefined && values[clamped] !== selected) {
        onSelect(values[clamped]);
      }
    }, 120);
  };

  return (
    <div
      className="reg-scroll-column"
      style={{
        width,
        height: PICKER_HEIGHT,
        position: "relative",
      }}
      aria-label={ariaLabel}
    >
      <div
        aria-hidden
        className="reg-scroll-column-window"
        style={{
          top: PAD,
          height: ITEM_HEIGHT,
        }}
      />
      <div
        ref={ref}
        onScroll={handleScroll}
        style={{
          height: PICKER_HEIGHT,
          overflowY: "auto",
          scrollSnapType: "y mandatory",
          scrollbarWidth: "thin",
        }}
      >
        <div style={{ height: PAD }} />
        {values.map((v) => {
          const active = v === selected;
          return (
            <div
              key={String(v)}
              onClick={() => {
                onSelect(v);
                scrollToIndex(values.indexOf(v), true);
              }}
              style={{
                height: ITEM_HEIGHT,
                scrollSnapAlign: "center",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: active ? 17 : 15,
                fontWeight: active ? 600 : 500,
                color: active ? "#2a2620" : "#667085",
                cursor: "pointer",
                userSelect: "none",
              }}
            >
              {format ? format(v) : v}
            </div>
          );
        })}
        <div style={{ height: PAD }} />
      </div>
    </div>
  );
}

function TimeWindowPicker({ range, index, onChange }) {
  const title = index === 0 ? "First time window" : "Second time window";
  const setPart = (patch) => onChange({ ...range, ...patch });

  return (
    <div role="group" aria-label={title}>
      <div className="reg-open-close-label">{title} — Open</div>
      <div style={{ display: "flex", gap: 4, alignItems: "flex-end" }}>
        <ScrollNumberColumn
          values={HOURS_12}
          selected={range.oh}
          onSelect={(v) => setPart({ oh: v })}
          width={44}
          ariaLabel={`${title} opening hour`}
        />
        <ScrollNumberColumn
          values={MINUTES}
          selected={range.om}
          onSelect={(v) => setPart({ om: v })}
          width={44}
          format={(m) => pad2(m)}
          ariaLabel={`${title} opening minute`}
        />
        <ScrollNumberColumn
          values={PERIODS}
          selected={range.op}
          onSelect={(v) => setPart({ op: v })}
          width={52}
          ariaLabel={`${title} opening AM or PM`}
        />
      </div>
      <div className="reg-open-close-label" style={{ marginTop: 10 }}>
        {title} — Close
      </div>
      <div style={{ display: "flex", gap: 4, alignItems: "flex-end" }}>
        <ScrollNumberColumn
          values={HOURS_12}
          selected={range.ch}
          onSelect={(v) => setPart({ ch: v })}
          width={44}
          ariaLabel={`${title} closing hour`}
        />
        <ScrollNumberColumn
          values={MINUTES}
          selected={range.cm}
          onSelect={(v) => setPart({ cm: v })}
          width={44}
          format={(m) => pad2(m)}
          ariaLabel={`${title} closing minute`}
        />
        <ScrollNumberColumn
          values={PERIODS}
          selected={range.cp}
          onSelect={(v) => setPart({ cp: v })}
          width={52}
          ariaLabel={`${title} closing AM or PM`}
        />
      </div>
    </div>
  );
}

const StoreHoursScrollPicker = ({ value, onChange, id }) => {
  const parsedValue = parseStoreHours(value);
  const [days, setDays] = useState(parsedValue.days);
  const [ranges, setRanges] = useState(parsedValue.ranges);
  const [legacyHint, setLegacyHint] = useState(
    Boolean(value && !parsedValue.matched),
  );
  const previousValueRef = useRef(value);

  useEffect(() => {
    if (previousValueRef.current === value) return;
    previousValueRef.current = value;
    const parsed = parseStoreHours(value);
    setDays(parsed.days);
    setRanges(parsed.ranges);
    setLegacyHint(Boolean(value && !parsed.matched));
  }, [value]);

  const emit = (nextDays, nextRanges) => {
    setLegacyHint(false);
    onChange(formatStoreHours(nextDays, nextRanges));
  };

  const toggleDay = (day) => {
    const nextDays = days.includes(day)
      ? days.filter((selectedDay) => selectedDay !== day)
      : ALL_DAYS.filter(
          (availableDay) => days.includes(availableDay) || availableDay === day,
        );
    if (!nextDays.length) return;
    setDays(nextDays);
    emit(nextDays, ranges);
  };

  const updateRange = (index, nextRange) => {
    const nextRanges = ranges.map((range, rangeIndex) =>
      rangeIndex === index ? nextRange : range,
    );
    setRanges(nextRanges);
    emit(days, nextRanges);
  };

  const addTimeWindow = () => {
    const nextRanges = splitRange(ranges[0]);
    setRanges(nextRanges);
    emit(days, nextRanges);
  };

  const removeTimeWindow = () => {
    const nextRanges = [
      {
        ...ranges[0],
        ch: ranges[1].ch,
        cm: ranges[1].cm,
        cp: ranges[1].cp,
      },
    ];
    setRanges(nextRanges);
    emit(days, nextRanges);
  };

  return (
    <div id={id} style={{ width: "100%" }}>
      <p className="reg-section-label" style={{ marginTop: 16 }}>
        Days of Operation
      </p>
      <fieldset
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px 14px",
          border: 0,
          margin: "0 0 16px",
          padding: 0,
        }}
      >
        <legend className="reg-hint">
          Select the days customers can pick up packages.
        </legend>
        {DAYS.map(({ id: day, label }) => (
          <label
            key={day}
            style={{ display: "flex", alignItems: "center", gap: 6 }}
          >
            <input
              type="checkbox"
              checked={days.includes(day)}
              disabled={days.length === 1 && days.includes(day)}
              onChange={() => toggleDay(day)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <p className="reg-section-label">Hours of Operation</p>
      <p className="reg-hint">
        Set one time window, or split your hours into two windows during the
        day.
      </p>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "center",
          gap: 20,
          flexWrap: "wrap",
        }}
      >
        {ranges.map((range, index) => (
          <TimeWindowPicker
            key={index}
            range={range}
            index={index}
            onChange={(nextRange) => updateRange(index, nextRange)}
          />
        ))}
      </div>
      <div style={{ textAlign: "center", marginTop: 12 }}>
        {ranges.length === 1 ? (
          <button
            type="button"
            className="reg-btn-secondary"
            onClick={addTimeWindow}
          >
            Split into two time windows
          </button>
        ) : (
          <button
            type="button"
            className="reg-btn-secondary"
            onClick={removeTimeWindow}
          >
            Remove second time window
          </button>
        )}
      </div>
      <div className="reg-store-hours-summary">
        {formatStoreHours(days, ranges)}
      </div>
      {legacyHint && (
        <p className="reg-hint" style={{ marginTop: 10, textAlign: "center" }}>
          Saved hours used a different format. Update the days or times to
          replace them.
        </p>
      )}
    </div>
  );
};

export default StoreHoursScrollPicker;
