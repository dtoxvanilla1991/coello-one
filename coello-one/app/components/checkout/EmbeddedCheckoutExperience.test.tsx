import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { render, screen, waitFor } from "@testing-library/react";
import { LocaleContext } from "@/localization/LocaleContext";

mock.module("@/components/CheckoutForm", () => ({
  CheckoutForm: ({ clientSecret }: { clientSecret: string }) => (
    <div data-testid="checkout-form">{clientSecret}</div>
  ),
}));

const { EmbeddedCheckoutExperience } = await import("./EmbeddedCheckoutExperience");

describe("EmbeddedCheckoutExperience", () => {
  afterEach(() => {
    mock.restore();
  });

  it("requests a client secret on mount", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ clientSecret: "cs_test" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<EmbeddedCheckoutExperience />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("checkout-form").textContent).toContain("cs_test");
  });

  it("surfaces an error when the API call fails", async () => {
    const fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: "Server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );

    render(<EmbeddedCheckoutExperience />);

    await waitFor(() =>
      expect(screen.getByText(/unable to load the secure checkout experience/i)).toBeTruthy(),
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: /retry checkout/i })).toBeTruthy();
  });

  it("resets checkout state when the effect restarts", async () => {
    let resolveInitialRequest!: (response: Response) => void;
    let resolveRestartedRequest!: (response: Response) => void;
    const initialRequest = new Promise<Response>((resolve) => {
      resolveInitialRequest = resolve;
    });
    const restartedRequest = new Promise<Response>((resolve) => {
      resolveRestartedRequest = resolve;
    });
    const fetchMock = spyOn(globalThis, "fetch")
      .mockReturnValueOnce(initialRequest)
      .mockReturnValueOnce(restartedRequest);

    const { rerender } = render(
      <LocaleContext.Provider value="en-GB">
        <EmbeddedCheckoutExperience />
      </LocaleContext.Provider>,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    resolveInitialRequest(
      new Response(JSON.stringify({ error: "Server error" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await waitFor(() =>
      expect(screen.getByText(/unable to load the secure checkout experience/i)).toBeTruthy(),
    );

    rerender(
      <LocaleContext.Provider value="es-ES">
        <EmbeddedCheckoutExperience />
      </LocaleContext.Provider>,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(screen.getByText(/preparando tu sesion de pago/i)).toBeTruthy();
    expect(screen.queryByText(/unable to load the secure checkout experience/i)).toBeNull();
    expect(screen.queryByTestId("checkout-form")).toBeNull();

    resolveRestartedRequest(
      new Response(JSON.stringify({ clientSecret: "cs_test_restarted" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId("checkout-form").textContent).toContain("cs_test_restarted"),
    );
  });
});
