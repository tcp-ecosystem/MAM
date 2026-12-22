package com.mam.ide;

import com.intellij.lang.annotation.AnnotationBuilder;
import com.intellij.lang.annotation.AnnotationHolder;
import com.intellij.lang.annotation.Annotator;
import com.intellij.lang.annotation.HighlightSeverity;
import com.intellij.openapi.diagnostic.Logger;
import com.intellij.openapi.util.TextRange;
import com.intellij.psi.PsiElement;
import com.intellij.psi.PsiFile;
import org.jetbrains.annotations.NotNull;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public final class MamAnnotator implements Annotator {

  private static final Logger LOG = Logger.getInstance(MamAnnotator.class);

  @Override
  public void annotate(@NotNull PsiElement element, @NotNull AnnotationHolder holder) {
    if (!(element instanceof PsiFile)) {
      return;
    }
    PsiFile file = (PsiFile) element;
    if (file.getFileType() != MamFileType.INSTANCE) {
      return;
    }
    String path = file.getVirtualFile() != null ? file.getVirtualFile().getPath() : null;
    if (path == null) {
      return;
    }
    try {
      Process process = new ProcessBuilder("mam", "validate", path)
          .redirectErrorStream(true)
          .start();
      String output = readAll(process.getInputStream());
      int exitCode = process.waitFor();
      if (exitCode != 0) {
        String message = output.isBlank()
            ? "mam validate exited with code " + exitCode
            : output.trim();
        for (String line : message.split("\\R")) {
          if (line.isBlank()) {
            continue;
          }
          AnnotationBuilder builder = holder.newAnnotation(HighlightSeverity.ERROR, line.trim());
          int textLength = file.getTextLength();
          if (textLength > 0) {
            builder.range(new TextRange(0, Math.min(1, textLength)));
          }
          builder.create();
        }
      }
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      LOG.warn("Interrupted while running 'mam validate' for " + path, e);
    } catch (IOException e) {
      LOG.warn("Failed to run 'mam validate' for " + path, e);
    }
  }

  private static String readAll(InputStream stream) throws IOException {
    StringBuilder builder = new StringBuilder();
    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
      String line;
      while ((line = reader.readLine()) != null) {
        builder.append(line).append('\n');
      }
    }
    return builder.toString();
  }
}