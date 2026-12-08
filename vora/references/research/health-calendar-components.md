# 健身饮食月历组件调研

日期：2026-09-25。目标：单月、相邻月日期补位、训练摘要和农历，不需要事件拖拽或日程排期。

- React DayPicker 9.14：已有包内依赖，受控 month、showOutsideDays、fixedWeeks 可满足单月布局；自定义 DayButton 组合默认组件，保留键盘、焦点和 aria 属性。采用。
  - https://daypicker.dev/v9/docs/navigation
  - https://daypicker.dev/v9/docs/appearance
  - https://daypicker.dev/v9/guides/custom-components
- FullCalendar：支持 showNonCurrentDates，面向事件日历；本任务无需引入额外事件调度组件。
  - https://fullcalendar.io/docs/showNonCurrentDates
- Apple Calendar：支持选择一周起始日、同时显示替代历法。视觉依据为用户提供的月视图截图：周日开头、左农历右公历、无表头边框、邻月置灰；不复制节日事件。
  - https://support.apple.com/en-il/guide/calendar/icl26668/mac

已采纳约束独立维护于插件 README 和健康产品方案，本文仅为调研来源。
