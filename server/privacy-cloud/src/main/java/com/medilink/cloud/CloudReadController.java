package com.medilink.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.medilink.core.response.R;
import com.medilink.core.exception.MediLinkBusinessException;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class CloudReadController {
    private static final String READER = "X-MediLink-Reader";
    private final CloudReads reads;

    @PostMapping("/privacy/resolve")
    public R<JsonNode> resolve(@RequestHeader(READER) String ticket, @RequestBody JsonNode input) {
        return R.data(reads.resolve(ticket, input));
    }
    @PostMapping("/privacy/precheck")
    public R<JsonNode> precheck(@RequestHeader(READER) String ticket, @RequestBody JsonNode input) {
        return R.data(reads.precheck(ticket, input));
    }
    @PostMapping("/privacy/transform")
    public ResponseEntity<FileSystemResource> transform(@RequestHeader(READER) String ticket, @RequestBody JsonNode input) {
        return reads.transform(ticket, input);
    }
    @PostMapping("/privacy/opens")
    public R<JsonNode> opens(@RequestHeader(READER) String ticket, @RequestBody JsonNode input) {
        return R.data(reads.opens(ticket, input));
    }
    @ExceptionHandler(MediLinkBusinessException.class)
    public R<Void> rejected(MediLinkBusinessException error) { return R.fail(error.getMessage()); }
}
