<script setup lang="ts">
definePageMeta({ layout: "standalone" });

import StandaloneDocument from "../components/StandaloneDocument.vue";
import { useStandaloneHead } from "../composables/useStandaloneHead";

useStandaloneHead({
  title: "Unsupported Browser",
  description:
    "Your browser is not supported. Please upgrade to a modern browser to access Steve Hsu (什五)'s Link-Hub.",
});
</script>

<template>
  <StandaloneDocument
    sticker="sad"
    sticker-alt="A chibi sticker of Kato holding a broken heart."
    heading="Unsupported Browser"
    action-label="Try again"
    action-href="/index.html"
    spaced-action
  >
    <p>Your browser is too old or unrecognizable to access this website.</p>
    <p>
      <span class="opacity-75"
        >Please upgrade or change to one of the following modern browsers:</span
      >
    </p>
    <template #detail>
      <table>
        <tbody>
          <tr>
            <td>
              <a class="external-link" href="https://www.google.com/chrome/">
                <img
                  alt="Google Chrome"
                  src="/images/png/icons/google-chrome.png"
                  width="40"
                  height="40"
                />
              </a>
            </td>
            <td>
              <a class="external-link" href="https://www.microsoft.com/edge/">
                <img
                  alt="Microsoft Edge"
                  src="/images/png/icons/microsoft-edge.png"
                  width="40"
                  height="40"
                />
              </a>
            </td>
            <td>
              <a class="external-link" href="https://www.firefox.com/">
                <img
                  alt="Mozilla Firefox"
                  src="/images/png/icons/mozilla-firefox.png"
                  width="40"
                  height="40"
                />
              </a>
            </td>
            <td>
              <a class="external-link" href="https://www.opera.com/">
                <img
                  alt="Opera"
                  src="/images/png/icons/opera.png"
                  width="40"
                  height="40"
                />
              </a>
            </td>
            <td>
              <a class="external-link" href="https://www.apple.com/safari/">
                <img
                  alt="Apple Safari"
                  src="/images/png/icons/apple-safari.png"
                  width="40"
                  height="40"
                />
              </a>
            </td>
          </tr>
          <tr class="opacity-75 small align-center">
            <td>≥ 61</td>
            <td>≥ 79</td>
            <td>≥ 60</td>
            <td>≥ 48</td>
            <td>≥ 14</td>
          </tr>
        </tbody>
      </table>
    </template>
    <template #footnote>
      <p class="small opacity-50">
        If your browser has been changed, click the button above.
      </p>
    </template>
  </StandaloneDocument>
</template>
