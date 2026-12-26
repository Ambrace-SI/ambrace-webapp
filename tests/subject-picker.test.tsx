// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";

import { SubjectPicker } from "@/components/app/subject-picker";

const SENIOR = [
  { id: "physics", name: "Physics", streams: ["science"] },
  { id: "accountancy", name: "Accountancy", streams: ["commerce"] },
  {
    id: "english-core",
    name: "English Core",
    streams: ["science", "commerce", "humanities"],
  },
];
const JUNIOR = [
  { id: "mathematics", name: "Mathematics", streams: [] },
  { id: "science", name: "Science", streams: [] },
];

function Picker({
  subjects,
  start = [],
}: {
  subjects: typeof SENIOR;
  start?: string[];
}) {
  const [value, setValue] = useState(start);
  return (
    <SubjectPicker subjects={subjects} value={value} onChange={setValue} />
  );
}

const names = () =>
  screen.getAllByRole("checkbox").map((box) => box.parentElement?.textContent);

afterEach(cleanup);

test("every stream is on offer beside All, and All brings the full list back", async () => {
  const user = userEvent.setup();
  render(<Picker subjects={SENIOR} />);

  const all = screen.getByRole("radio", { name: "All" });
  expect((all as HTMLInputElement).checked).toBe(true);

  await user.click(screen.getByRole("radio", { name: "Commerce" }));
  expect(names()).toEqual(["Accountancy", "English Core"]);

  await user.click(all);
  expect(names()).toEqual(["Physics", "Accountancy", "English Core"]);
});

test("a class without streams shows no stream question", () => {
  render(<Picker subjects={JUNIOR} />);

  expect(screen.queryByRole("radiogroup")).toBeNull();
  expect(names()).toEqual(["Mathematics", "Science"]);
});

test("it says how many are selected, and Clear unticks them all", async () => {
  const user = userEvent.setup();
  render(<Picker subjects={JUNIOR} />);

  expect(screen.getByRole("status").textContent).toBe("None selected yet");
  expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();

  await user.click(screen.getByRole("checkbox", { name: "Mathematics" }));
  await user.click(screen.getByRole("checkbox", { name: "Science" }));
  expect(screen.getByRole("status").textContent).toBe("2 selected");

  await user.click(screen.getByRole("button", { name: "Clear" }));
  expect(screen.getByRole("status").textContent).toBe("None selected yet");
  expect(
    screen
      .getAllByRole("checkbox")
      .every((box) => !(box as HTMLInputElement).checked),
  ).toBe(true);
});

test("a subject ticked under another stream stays in view, and is counted", async () => {
  const user = userEvent.setup();
  render(<Picker subjects={SENIOR} start={["accountancy"]} />);

  await user.click(screen.getByRole("radio", { name: "Science" }));

  expect(names()).toEqual(["Physics", "Accountancy", "English Core"]);
  expect(screen.getByRole("status").textContent).toBe("1 selected");
});

test("no more than twelve can be ticked, and it says why", async () => {
  const user = userEvent.setup();
  const many = Array.from({ length: 14 }, (_, index) => ({
    id: `subject-${index}`,
    name: `Subject ${index}`,
    streams: [],
  }));
  render(<Picker subjects={many} start={many.slice(0, 11).map((s) => s.id)} />);

  await user.click(screen.getByRole("checkbox", { name: "Subject 11" }));

  expect(screen.getByRole("status").textContent).toBe(
    "12 selected, the most you can choose",
  );
  const spare = screen.getByRole("checkbox", {
    name: "Subject 12",
  }) as HTMLInputElement;
  expect(spare.disabled).toBe(true);
  // Unticking one frees a place.
  await user.click(screen.getByRole("checkbox", { name: "Subject 0" }));
  expect(spare.disabled).toBe(false);
});

test("a saved subject the class no longer has is not counted", () => {
  render(<Picker subjects={JUNIOR} start={["science", "retired-subject"]} />);

  expect(screen.getByRole("status").textContent).toBe("1 selected");
});

test("a stream the class no longer has stops narrowing the list", async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Picker subjects={SENIOR} />);
  await user.click(screen.getByRole("radio", { name: "Science" }));

  // The class was changed on another device while the list was open.
  rerender(<Picker subjects={JUNIOR} />);

  expect(names()).toEqual(["Mathematics", "Science"]);
});
