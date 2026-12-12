// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TechnicalProfileDateSelect } from "./technical-profile-date-select";

afterEach(cleanup);
const dates = Array.from({ length: 7500 }, (_, i) => ({ value: String(i), label: `Observation ${i}` }));

it("retains every MAX date and both endpoints in the native menu", () => {
  const view = render(<TechnicalProfileDateSelect label="Profile start" options={dates} value="7499" onChange={() => {}}/>);
  const select = view.getByLabelText("Profile start") as HTMLSelectElement;
  expect(select.options).toHaveLength(7500);
  expect(select.options[0].value).toBe("0");
  expect(select.options[7499].value).toBe("7499");
  expect(select.value).toBe("7499");
});

it("keeps option identity for value-only changes and emits the selected timestamp", () => {
  const onChange = vi.fn();
  const view = render(<TechnicalProfileDateSelect label="Profile start" options={dates} value="0" onChange={onChange}/>);
  const select = view.getByLabelText("Profile start") as HTMLSelectElement;
  const first = select.options[0];
  view.rerender(<TechnicalProfileDateSelect label="Profile start" options={dates} value="1234" onChange={onChange}/>);
  expect(select.options[0]).toBe(first);
  expect(select.value).toBe("1234");
  fireEvent.change(select, { target: { value: "7499" } });
  expect(onChange).toHaveBeenCalledWith("7499");
});

it("replaces obsolete dates without stale options or HTML interpretation", () => {
  const view = render(<TechnicalProfileDateSelect label="Profile end" options={dates} value="7499" onChange={() => {}}/>);
  const select = view.getByLabelText("Profile end") as HTMLSelectElement;
  view.rerender(<TechnicalProfileDateSelect label="Profile end" options={[{ value: "new", label: "<img src=x onerror=alert(1)>" }]} value="new" onChange={() => {}}/>);
  expect(select.options).toHaveLength(1);
  expect(select.value).toBe("new");
  expect(select.options[0].textContent).toBe("<img src=x onerror=alert(1)>");
  expect(select.querySelector("img")).toBeNull();
});
