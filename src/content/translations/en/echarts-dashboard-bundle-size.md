---
title: "One chart took the admin bundle to 550,000 bytes: what I gave up by choosing ECharts"
description: "A per-day chart needed a navigator you drag to zoom, so I put Apache ECharts in the admin screen only. The admin bundle became 563,567 bytes (188,796 gzipped), and this is what that cost."
translatedFrom: 2026-12-06
source: obsidian
---

With only numbers on the dashboard, I could see no more than "12 today." Whether that was up or down from last week, whether it drops every weekend, which day the not-found questions spike: four numbers showed none of it. So I decided to add a chart by date. And because of that one chart, the admin bundle became more than 5 times the size of the visitor widget bundle.

> **Summary**
> Problem: The per-day question trend needed a navigator you drag to zoom a range, and drawing one by hand grew the handle and zoom code.
> Fix: I put Apache ECharts (Apache-2.0) in the admin screen only and imported just the modules I use. The visitor widget bundle is unchanged.
> Result: The admin bundle became 563,567 bytes (188,796 gzipped), and the ECharts part alone builds to 530,339 bytes (177,597 gzipped). That is what I paid for one chart.

## What four numbers didn't show

The requirement read like this: from the first recorded day to today, show an area chart stacking "answered from the material" and "not found" per day, and show that day's numbers on hover. That was all at first.

As I built it, I needed a range. Drawing everything from the first record to today on one screen means that the longer the service runs, the more a day shrinks to a single dot, and nothing is visible. Fixing it to the last 7 days, on the other hand, makes "compare with last month" impossible. So I put a range slider under the chart and let the user drag the handles to zoom into a range. I also put 7-day, 30-day, 90-day, and all buttons, and the total for the zoomed range is recomputed above the chart.

That "drag to zoom" is why I needed a library. Drawing one line is 30 lines of code, but dragging both handles, keeping a minimum width, recomputing the axis labels, and showing the whole shape dimmed inside the slider grows fast.

## Three roads

I compared three on 2026-12-03.

| Option | Upside | Catch |
| --- | --- | --- |
| Highcharts Stock | The shape I wanted (navigator, range zoom) is built in | By the 2026-12-03 decision, I judged that commercial use needs a paid license |
| Hand-drawn Canvas | No dependency, and I draw only what I need | The handle, zoom, and axis label code grows, and I have to handle accessibility and axis ticks myself |
| Apache ECharts 6 | The `dataZoom` slider is built in, it's Apache-2.0, and I import only the modules I use | The library itself is big |

I only reviewed Highcharts and didn't add it. It was the fastest way to the same shape, but by the 2026-12-03 judgment commercial use needs a paid license, so I passed. The decision record doesn't state the price and terms as fact; it only says I judged that a paid license is needed.

Building the Canvas one by hand would be fun once, but the goal of this screen wasn't to build a chart library. Handling axis ticks, tooltip position, keeping the zoom state, and keyboard accessibility myself would add days to one chart. I judged that the time was better spent on the inquiry classification screen.

## I put it in the admin screen only

The most important constraint was the visitor side. The widget goes onto other people's sites as a single script tag. Mix a chart library into it and every visitor downloads another 500,000 bytes. So ECharts went into the admin bundle only. The admin screen gives data only after login, and visitor pages don't receive this file.

With ECharts I don't import the whole thing; I bring in only the modules I use. Line chart, grid, tooltip, range slider, accessibility, and the SVG renderer.

```ts
// Example: import and register only the modules in use
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import {
  AriaComponent,
  DataZoomSliderComponent,
  GridComponent,
  TooltipComponent,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

echarts.use([
  LineChart,
  GridComponent,
  TooltipComponent,
  DataZoomSliderComponent,
  AriaComponent,
  SVGRenderer,
]);
```

This doesn't make the library smaller. The dependencies of the modules I picked are almost everything, so 530,000 bytes remain anyway. It is still smaller than a full import, and the code shows what is used.

## One option object

The chart is created once and the options are passed as one object. The colors are read from the admin screen's CSS variables, so the screen and the chart use the same palette.

```ts
// Example: create the chart once and pass the options as one block
const chart = echarts.init(container, null, { renderer: "svg" });
chart.setOption({
  aria: { enabled: true },
  animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  grid: { top: 12, right: 24, bottom: 72, left: 40 },
  tooltip: { trigger: "axis" },
  xAxis: { type: "category", boundaryGap: false, data: labels, axisLabel: { hideOverlap: true } },
  yAxis: { type: "value", minInterval: 1 },
  dataZoom: [{
    type: "slider",
    startValue: Math.max(0, labels.length - 30), // last 30 days at first
    endValue: labels.length - 1,
    minValueSpan: 1,     // never shrink below one point
    height: 40,
    brushSelect: false,  // no area-select handles
  }],
  series: [
    { name: "answered", type: "line", stack: "q", showSymbol: false, data: answered },
    { name: "unmatched", type: "line", stack: "q", showSymbol: false, data: unmatched },
  ],
});
```

The labels and series names are in Korean in the code. `건` counts questions, `오늘` is "today", and the two series are "answered from the material" and "not found".

`minInterval: 1` keeps a tick like 0.5 from appearing, since question counts are integers. `hideOverlap` thins out date labels when they overlap at a narrow width. I stacked the two series with `stack: "q"`. Answered is at the bottom and not found on top, so the total question count becomes the height of the area.

The first visible range is the last 30 days (all of it if the records are shorter than that). Showing everything from the start would make some days less than one pixel, so I open on a recent range and let it grow if needed.

## The range buttons and the slider look at the same place

Pressing a button changes the chart's zoom state directly. It doesn't draw per button; it tells ECharts "move to this range."

```ts
// Example: a range button only sends the zoom range to the chart
button.addEventListener("click", () =>
  chart.dispatchAction({
    type: "dataZoom",
    startValue: labels.length - n,
    endValue: labels.length - 1,
  }),
);
```

Whether you drag the slider or press a button, the result comes back as the same event. So the total text above the chart and the pressed state of the buttons are recomputed in one place. If the records are still short, buttons for longer ranges than that aren't drawn. With 14 days of records, only 7 days and all appear, and the 30-day button shows up after the records pass 30 days.

```ts
// Example: whether the slider is dragged or a button is pressed, recount the total in the same event
chart.on("datazoom", () => {
  const [zoom] = chart.getOption().dataZoom;
  updateSummary(zoom.startValue, zoom.endValue); // recount the total for the visible range
});
```

The total adds up the numbers passed to the chart as they are. Based on the visible range it rebuilds "N total, N answered (N%), N not found, N AI answers, N handled", and puts `aria-pressed="true"` only on the button whose value matches that range. If you set the slider to 9 days, no button is pressed. At exactly 7 days, the 7-day button is pressed.

## I measured the size

A build of the admin bundle is 563,567 bytes, 188,796 bytes gzipped (maximum compression). When I wrote the decision record it was about 548KB (about 187KB gzipped), and screens and features were added since, so it is a little bigger now.

I measured how much of it is the chart separately (2026-12-06, same build settings). Building an empty page that contains only the same import list gives 530,339 bytes, 177,597 bytes gzipped. The rest of the admin screen code is a little over 33KB. In other words, most of this bundle increase is one chart.

| Target | Size | gzip |
| --- | --- | --- |
| Visitor widget bundle | 104,587B | 32,066B |
| Admin bundle (total) | 563,567B | 188,796B |
| ECharts part | 530,339B | 177,597B |
| Rest of the admin screen | about 33KB | - |

The visitor widget bundle is the same before and after this work. The admin screen files are served with `no-cache` for the same reason as the widget. So the admin asks the server every time the screen opens, and this path has no ETag, so it downloads 550,000 bytes again every time. One or two admins use this screen, so I left it for now, but now that the bundle is bigger I think it is right to add an ETag or split the screen code.

## One point per day, so SVG

I chose SVG over canvas for the renderer. This chart has one point per day, so there is little to draw, and most of it is lines and text. With SVG the text stays real text, so labels don't blur when the width changes and it redraws. Canvas is strong for charts with a very large number of points, and this screen has no such values.

The place for the chart is created after the width is set. Recreating the chart every time the screen changes can initialize it at width 0 and leave an empty chart behind. So I check the width with a size observer and create it again or just refit the size when the place changes. The admin screen replaces the whole DOM when it redraws, so without this handling the chart disappears when you switch tabs.

## Accessibility I handled outside the library

The chart is a picture, and a screen reader can't read it. So I put two things alongside. I turned on ECharts' accessibility module to attach a summary description to the chart, and I put a text line with `aria-live` above the slider so that every zoom reads "7 days, 30 total …" again. The range buttons report their current state with `aria-pressed`. The goal is that someone who can't see the chart gets the same numbers. I also left the full date table there, collapsed.

Animation respects `prefers-reduced-motion`. Anyone who finds a chart growing as it draws uncomfortable sees the finished picture from the start.

## Tests look at the text, not the picture

Checking whether the chart pixels are right is less meaningful, so the browser test looks at the text and state. On opening the dashboard, "14 days" is visible; pressing the 7-day button changes the text to "7 days, 3 not found" and checks that `aria-pressed="true"` is on that button.

This check doesn't look at whether the chart actually zoomed. Instead it looks at whether the path that recounts the total when the slider moves is alive. If this test breaks when I change the chart library or bump the version, that is a signal that the zoom and the total have drifted apart.

## What I gained and what I gave up

What I gained is a screen where you pick a range and look. You can move between 7, 30, 90 days, and all of the questions stacked by day, and read that range's total in the same place. The slider, the buttons, the total text, and the accessibility text all move by looking at the same range value.

I gave things up too.

- I spent 530KB on one chart. The admin bundle is more than 5 times the visitor widget. Only admins download this file, so visitors are unaffected, but the admin's first screen got slower.
- I fitted the screen design to library options. I set colors, handles, slider height, and even the background graph through options, and this code has to be revisited when the library version changes.
- The test doesn't look at the chart picture. Whether the zoom actually looks right is for a person to see.
- The admin file is served with `no-cache` and no ETag, so every screen open downloads 550,000 bytes again. Only admins use it, so I'm living with it now, but this is the first thing to fix as the bundle grows.
- The screen isn't split, so opening the dashboard for the first time downloads the chart code along with it. The build tool warns that it is "over 500KB", and I left it for now.
- The table view shows all dates, not the zoomed range. The total text follows the zoomed range and the table is everything, so the two show different ranges.

## What's left

There is a place I didn't use a chart library. The list of not-found questions that came in most over 7 days is drawn as bars with CSS widths. It's a list where only the ratio matters, so it didn't need a library. Using a chart only where a chart is needed is the rule for now.

The next time I touch this screen I plan to look at three things first: pulling the chart code out to make the first screen lighter, measuring how points and labels hold up once there is more than a year of records, and making the zoomed range and the table's range one.
