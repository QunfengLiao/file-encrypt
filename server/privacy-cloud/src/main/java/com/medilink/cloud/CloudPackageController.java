package com.medilink.cloud;

import com.fasterxml.jackson.databind.JsonNode;
import com.medilink.core.exception.MediLinkBusinessException;
import com.medilink.core.response.R;
import com.medilink.web.privacy.PrivacyPeer;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import static com.medilink.web.privacy.SignedPackage.parse;

@RestController
@RequiredArgsConstructor
public class CloudPackageController {
    private final CloudPackages packages;

    @PostMapping(value = "/privacy/packages", consumes = "multipart/form-data")
    public R<JsonNode> upload(
            @RequestParam("meta") String meta, @RequestPart("cipher") MultipartFile cipher)
            throws IOException {
        return R.data(packages.upload(parse(meta.getBytes(StandardCharsets.UTF_8)), cipher));
    }

    @PostMapping(value = "/privacy/packages", consumes = "application/json")
    public R<JsonNode> service(
            @RequestHeader(value = PrivacyPeer.HEADER, required = false) String token,
            @RequestBody JsonNode input) {
        return R.data(packages.internal(token, input));
    }

    @ExceptionHandler(MediLinkBusinessException.class)
    public R<Void> rejected(MediLinkBusinessException e) {
        return R.fail(e.getMessage());
    }
}
