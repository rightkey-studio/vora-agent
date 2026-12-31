/** Video length control shared by the canvas and local creation. */
import { Slider } from '../../../../../packages/ui/settings.jsx'
import { Popup } from './Popup.jsx'

/**
 * @param {object} props Labels and estimates come from the caller. Discrete lengths replace the slider with children.
 * @returns {React.ReactElement} The current length and its popover.
 */
export function DurationPicker({ label, summary, range, unit, min, max, value, onChange, estimate, detail, children }) {
  return <Popup label={label} value={summary} sheet="board-params board-params-length" face={<span className="board-summary"><span>{summary}</span></span>}>
    {() => children ?? <div className="board-param">
      <p>{label}<span>{range}</span></p>
      <Slider {...{ label, unit, min, max, value, onChange }} />
      {estimate && <div className="board-duration-estimate"><output>{estimate}</output><span>{detail}</span></div>}
    </div>}
  </Popup>
}
