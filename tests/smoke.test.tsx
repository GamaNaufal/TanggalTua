import { render, screen } from "@testing-library/react";
import HomePage from "@/app/page";

test("renders TanggalTua home heading", () => {
  render(<HomePage />);
  expect(screen.getByRole("heading", { name: /TanggalTua/i })).toBeInTheDocument();
});
