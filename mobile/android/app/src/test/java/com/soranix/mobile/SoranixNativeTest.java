package com.soranix.mobile;

import static org.junit.Assert.*;

import com.getcapacitor.PluginMethod;

import org.junit.Test;

import java.util.Set;
import java.util.TreeSet;

/** SoranixNative (Capacitor's plugin, until Capacitor goes): it only hands every call to NativeApi. */
public class SoranixNativeTest {
    @Test public void everyMethodOfNativeApiIsForwardedAndNothingElseIs() {
        Set<String> forwarded = new TreeSet<>();
        for (java.lang.reflect.Method m : SoranixNative.class.getDeclaredMethods())
            if (m.isAnnotationPresent(PluginMethod.class)) forwarded.add(m.getName());
        assertEquals(new TreeSet<>(NativeApi.methods()), forwarded);
    }
}
