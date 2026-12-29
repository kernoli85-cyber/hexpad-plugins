# The Rust cmake crate overwrites CMAKE_<LANG>_FLAGS_RELEASE for the MSVC
# Visual Studio generator and drops the optimization flags. Restore them so
# whisper.cpp inference runs at full speed.
if(MSVC)
  foreach(lang C CXX)
    set(flags "${CMAKE_${lang}_FLAGS_RELEASE}")
    if(NOT flags MATCHES "[/-]O[12x]")
      set(CMAKE_${lang}_FLAGS_RELEASE "${flags} /O2 /Ob2 /DNDEBUG" CACHE STRING "" FORCE)
      set(CMAKE_${lang}_FLAGS_RELEASE "${flags} /O2 /Ob2 /DNDEBUG")
    endif()
  endforeach()
endif()
